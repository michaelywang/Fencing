import "server-only";
import { and, asc, eq, gt, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { getDb, type DbOrTx, type Tx } from "@/server/db";
import { events } from "@/server/db/schema";
import { AppError, badRequest, notFound } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import type { EventDoc } from "@/lib/schemas";
import { COMPETITION_KINDS, PLAN_KINDS, type EventKind } from "@/lib/constants";
import { addDays, formatDateMedium, isISODate, todayInTimeZone } from "@/lib/dates";
import { displayTitle } from "@/lib/practice";
import type { EventRecord } from "@/lib/view";
import { SHIFT_MAX_DAYS, SHIFT_MAX_PRACTICES, dayMinutes, emptyPlan, looksLikeAnchor, planMinutes, planOf, shiftSteps, withPlan, type PlanBrief, type ShiftDay, type ShiftPreview, type ShiftResult } from "@/lib/shift";
import { liveRow, lockSeason } from "@/server/live/store";
import { getEvent, lockRow, rowToDoc, saveEventTx, selectRecords, type EventRow } from "./events";
import { getSettings } from "./settings";
import { getTrack, lockTrack } from "./scope";
import { runOperation } from "./operations";
import { publishInTx, publishStatusOnly } from "./publishing";
import { isUuid } from "./ids";

const NON_DRILL = new Set(["break", "equipment", "closing"]);

function brief(doc: EventDoc): PlanBrief {
  const counts = new Map<string, number>();
  let drills = 0;
  for (const b of doc.blocks) {
    if (NON_DRILL.has(b.category)) continue;
    drills++;
    if (b.themeId) counts.set(b.themeId, (counts.get(b.themeId) ?? 0) + 1);
  }
  return {
    title: displayTitle(doc),
    theme: doc.theme,
    kind: doc.kind,
    drills,
    minutes: planMinutes(doc),
    themes: [...counts].map(([themeId, count]) => ({ themeId, count })).sort((a, b) => b.count - a.count),
  };
}

const isLogged = (doc: EventDoc) => !!doc.completedNotes.trim() || doc.blocks.some((b) => b.done !== null);

function dayOf(rec: { id: string; version: number; live?: { present: boolean }; publication?: EventRecord["publication"] }, doc: EventDoc, kept: boolean): ShiftDay {
  return {
    rowId: rec.id,
    version: rec.version,
    date: doc.date,
    startTime: doc.startTime,
    endTime: doc.endTime,
    dayMinutes: dayMinutes(doc),
    anchor: doc.anchor,
    suggested: looksLikeAnchor(doc),
    logged: isLogged(doc),
    kept,
    live: rec.live?.present ?? false,
    publication: rec.publication ?? "draft",
    plan: brief(doc),
  };
}

async function nextCompetition(db: DbOrTx, trackId: string, after: string) {
  const [c] = await db
    .select()
    .from(events)
    .where(and(eq(events.trackId, trackId), isNull(events.deletedAt), inArray(events.kind, [...COMPETITION_KINDS]), eq(events.status, "scheduled"), gt(events.date, after)))
    .orderBy(asc(events.date), sql`${events.startTime} NULLS FIRST`)
    .limit(1);
  return c ? { date: c.date, title: displayTitle(rowToDoc(c)), kind: c.kind as EventKind } : null;
}

interface WindowInput {
  until?: string | null;
  /** Row ids kept in place. Omitted = saved anchors + suggested pre-competition days. */
  keep?: string[] | null;
}

function resolveWindow(first: EventDoc, today: string, comp: { date: string } | null, input: WindowInput) {
  const maxUntil = addDays(first.date, SHIFT_MAX_DAYS);
  const defaultUntil = comp ? addDays(comp.date, -1) : addDays(first.date, 13);
  let until = input.until && isISODate(input.until) ? input.until : defaultUntil;
  if (until > maxUntil) until = maxUntil;
  const from = first.date >= today ? addDays(first.date, 1) : today;
  return { from, until, defaultUntil: defaultUntil > maxUntil ? maxUntil : defaultUntil, maxUntil };
}

/** The practices that follow (same track, scheduled, today or later), in order. */
async function windowRows(db: DbOrTx, trackId: string, from: string, until: string, lock: boolean): Promise<EventRow[]> {
  if (until < from) return [];
  const q = db
    .select()
    .from(events)
    .where(and(eq(events.trackId, trackId), isNull(events.deletedAt), inArray(events.kind, [...PLAN_KINDS]), eq(events.status, "scheduled"), gte(events.date, from), lte(events.date, until)))
    .orderBy(asc(events.date), sql`${events.startTime} NULLS FIRST`, asc(events.createdAt))
    .limit(SHIFT_MAX_PRACTICES + 1);
  return lock ? q.for("update") : q;
}

function keptFor(doc: EventDoc, id: string, keep: string[] | null | undefined): boolean {
  if (isLogged(doc)) return true;
  return keep ? keep.includes(id) : doc.anchor || looksLikeAnchor(doc);
}

function assertCancelable(doc: EventDoc) {
  if (!PLAN_KINDS.includes(doc.kind)) throw badRequest("Only practices can shift their plans forward.");
  if (doc.status === "canceled") throw new AppError(409, "already_canceled", "This practice is already canceled.");
}

/** Read-only: what a cancel-and-shift would do. */
export async function previewShift(rowId: string, input: WindowInput): Promise<ShiftPreview> {
  const db = getDb();
  const rec = await getEvent(rowId);
  if (!rec) throw notFound("Event not found.");
  assertCancelable(rec);
  const track = await getTrack(rec.trackId, db);
  if (!track || track.deletedAt) throw notFound("That planning track no longer exists.");
  const settings = await getSettings(db);
  const today = todayInTimeZone(settings.timezone);
  const comp = await nextCompetition(db, rec.trackId, rec.date);
  const w = resolveWindow(rec, today, comp, input);
  const rows = await windowRows(db, rec.trackId, w.from, w.until, false);
  const truncated = rows.length > SHIFT_MAX_PRACTICES;
  const ids = rows.slice(0, SHIFT_MAX_PRACTICES).map((r) => r.id);
  const recs = ids.length ? await selectRecords(db, inArray(events.id, ids)) : [];
  const byId = new Map(recs.map((r) => [r.id, r]));
  const days = ids.flatMap((id) => {
    const r = byId.get(id);
    return r ? [dayOf(r, r, keptFor(r, id, input.keep))] : [];
  });
  return {
    canceled: { ...dayOf(rec, rec, false), reason: rec.cancelReason },
    nextCompetition: comp,
    until: w.until,
    defaultUntil: w.defaultUntil,
    maxUntil: w.maxUntil,
    today,
    days,
    chain: [rec.id, ...days.filter((d) => !d.kept).map((d) => d.rowId)],
    truncated,
  };
}

export interface ShiftInput extends WindowInput {
  reason: string;
  /** Row id whose plan is dropped (one of the following practices). null = don't shift: just cancel. */
  drop: string | null;
  /** The chain and versions the coach reviewed; a mismatch means the schedule changed meanwhile. */
  expectChain?: string[] | null;
  versions?: Record<string, number> | null;
  /** none = drafts only; cancel = publish only the cancellation (status + reason); all = also publish the moved plans for days that are already public. */
  publish: "none" | "cancel" | "all";
  operationId?: string | null;
}


function stale(): AppError {
  return new AppError(409, "shift_stale", "The schedule changed since you opened this (someone edited, added or moved a practice). Review the updated list and try again.");
}

/** Cancel a practice and (optionally) move the following plans forward, in one transaction. */
export async function cancelAndShift(actor: SessionUser, rowId: string, input: ShiftInput): Promise<ShiftResult & { replayed?: boolean }> {
  if (!isUuid(rowId)) throw notFound("Event not found.");
  if (input.drop !== null && !isUuid(input.drop)) throw badRequest("Choose which plan to drop.");
  const pre = await getEvent(rowId);
  if (!pre) throw notFound("Event not found.");
  const trackPre = await getTrack(pre.trackId);
  if (!trackPre || trackPre.deletedAt) throw notFound("That planning track no longer exists.");
  const reason = input.reason.trim().slice(0, 300);

  return runOperation(input.operationId, input.drop ? "cancel-shift" : "cancel", actor, trackPre.seasonId, async (tx: Tx) => {
    const season = input.publish !== "none" ? await lockSeason(tx, trackPre.seasonId) : null;
    const track = await lockTrack(tx, trackPre.id);
    const row0 = await lockRow(tx, rowId);
    const doc0 = rowToDoc(row0);
    assertCancelable(doc0);
    const expectV = input.versions ?? {};
    if (expectV[rowId] !== undefined && expectV[rowId] !== row0.version) throw stale();

    // --- No shift: a plain cancellation (the plan stays on the canceled day).
    if (!input.drop) {
      const next: EventDoc = { ...doc0, status: "canceled", cancelReason: reason };
      const { row: updated } = await saveEventTx(tx, actor, rowId, row0.version, next, { action: "cancel", summary: `Canceled${reason ? `: ${reason}` : ""}` });
      const published = season ? await publishStatusOnly(tx, actor, season, track, row0, updated, { canceled: true, reason, operationId: input.operationId }) : false;
      return { canceledRowId: rowId, moved: 0, droppedRowId: null, published: published ? 1 : 0, movedTo: null };
    }

    // --- Shift: recompute the chain under lock and compare with what the coach reviewed.
    const settings = await getSettings(tx);
    const today = todayInTimeZone(settings.timezone);
    const comp = await nextCompetition(tx, track.id, doc0.date);
    const w = resolveWindow(doc0, today, comp, input);
    const rows = (await windowRows(tx, track.id, w.from, w.until, true)).slice(0, SHIFT_MAX_PRACTICES);
    const docs = new Map<string, { row: EventRow; doc: EventDoc }>([[row0.id, { row: row0, doc: doc0 }]]);
    for (const r of rows) docs.set(r.id, { row: r, doc: rowToDoc(r) });
    const chain = [row0.id, ...rows.filter((r) => !keptFor(docs.get(r.id)!.doc, r.id, input.keep)).map((r) => r.id)];
    if (input.expectChain && input.expectChain.join(",") !== chain.join(",")) throw stale();
    for (const id of chain) {
      if (expectV[id] !== undefined && expectV[id] !== docs.get(id)!.row.version) throw stale();
    }
    const dropIdx = chain.indexOf(input.drop);
    if (dropIdx < 1) throw badRequest("Choose one of the following practices' plans to drop.");

    const steps = shiftSteps(chain, dropIdx);
    const firstTo = docs.get(chain[1])!.doc;
    const movedNote = `Plan moved to ${formatDateMedium(firstTo.date)}`;
    const cancelReason = (reason ? `${reason} · ${movedNote}` : movedNote).slice(0, 500);
    const dropped = docs.get(chain[dropIdx])!.doc;
    const touched: EventRow[] = [];
    for (const step of steps) {
      const target = docs.get(step.rowId)!;
      let next: EventDoc;
      let summary: string;
      if (step.from === null) {
        next = { ...withPlan(target.doc, emptyPlan(target.doc)), status: "canceled", cancelReason };
        summary = `Canceled${reason ? `: ${reason}` : ""}; plan moved to ${formatDateMedium(firstTo.date)}`;
      } else {
        const src = docs.get(step.from)!.doc;
        next = withPlan(target.doc, planOf(src));
        summary = `Plan moved here from ${formatDateMedium(src.date)}${step.from === rowId ? " (canceled)" : ""}`;
        if (step.rowId === chain[dropIdx]) summary += `; replaced “${displayTitle(dropped)}” (restore it from History if needed)`;
      }
      const { row: updated } = await saveEventTx(tx, actor, step.rowId, target.row.version, next, { action: "shift", summary });
      touched.push(updated);
    }

    let published = 0;
    if (season && input.publish === "cancel") {
      published = (await publishStatusOnly(tx, actor, season, track, row0, touched[0], { canceled: true, reason: cancelReason, operationId: input.operationId })) ? 1 : 0;
    } else if (season && input.publish === "all") {
      const liveIds: string[] = [];
      for (const r of touched) if (await liveRow(tx, r.logicalId)) liveIds.push(r.id);
      if (liveIds.length) {
        const res = await publishInTx(tx, actor, season, track, {
          trackId: track.id,
          mode: "selected",
          rowIds: liveIds,
          note: `Practice canceled ${formatDateMedium(doc0.date)}${reason ? ` (${reason})` : ""}. The next ${steps.length - 1} practice plan${steps.length === 2 ? "" : "s"} moved forward.`.slice(0, 280),
          operationId: input.operationId,
        });
        published = res.published;
      }
    }
    return { canceledRowId: rowId, moved: steps.length - 1, droppedRowId: chain[dropIdx], published, movedTo: firstTo.date };
  });
}
