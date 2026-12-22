import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { ZodError } from "zod";
import { getDb, type DbOrTx, type Tx } from "@/server/db";
import { rosterFencers, rosterSeasons, seasons } from "@/server/db/schema";
import { AppError, ConflictError, badRequest, notFound } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import { audit } from "@/server/audit";
import { compareFencers, fencerInputSchema, nameKey, parseRoster, type ClassYear, type FencerInput, type ParsedRow, type PublicFencer } from "@/lib/hub/roster";
import { sanitizeLine } from "@/lib/text";
import type { Weapon } from "@/lib/weapons";
import { isUuid } from "./ids";

/**
 * Coach side of the roster. PRIVACY: names never go into the audit log, error
 * reports, the calendar feed or the public JSON routes. Logs record counts.
 */
export interface CoachFencer extends PublicFencer {
  version: number;
}

export interface CoachRoster {
  seasonId: string;
  publishedAt: string | null;
  /** Version of the whole list: +1 on every change. 0 = no roster yet. */
  version: number;
  fencers: CoachFencer[];
}

/**
 * Runs a roster write. Database errors quote the values they were given, so
 * they are replaced by one without names before anything can log them.
 */
async function rosterTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await getDb().transaction(fn);
  } catch (err) {
    if (err instanceof AppError || err instanceof ZodError) throw err;
    const cause = (err as { cause?: { code?: unknown } })?.cause;
    throw new Error(`Roster database error${typeof cause?.code === "string" ? ` (${cause.code})` : ""}`);
  }
}

type Row = typeof rosterFencers.$inferSelect;
const toFencer = (r: Row): CoachFencer => ({ id: r.id, name: r.name, year: r.classYear, weapons: r.weapons as Weapon[], team: r.team, version: r.version });

export async function getRoster(seasonId: string, db: DbOrTx = getDb()): Promise<CoachRoster> {
  if (!isUuid(seasonId)) throw notFound("Season not found.");
  const [meta] = await db.select().from(rosterSeasons).where(eq(rosterSeasons.seasonId, seasonId)).limit(1);
  const rows = await db.select().from(rosterFencers).where(eq(rosterFencers.seasonId, seasonId));
  return {
    seasonId,
    publishedAt: meta?.publishedAt ? new Date(meta.publishedAt).toISOString() : null,
    version: meta?.version ?? 0,
    fencers: rows.map(toFencer).sort(compareFencers),
  };
}

/** Locks a season's roster for the rest of the transaction and returns its current state. */
async function lockRoster(tx: Tx, seasonId: unknown) {
  if (!isUuid(seasonId)) throw notFound("Season not found.");
  const [season] = await tx.select({ id: seasons.id, endDate: seasons.endDate }).from(seasons).where(eq(seasons.id, seasonId)).limit(1);
  if (!season) throw notFound("Season not found.");
  await tx.insert(rosterSeasons).values({ seasonId, version: 0 }).onConflictDoNothing();
  const [meta] = await tx.select().from(rosterSeasons).where(eq(rosterSeasons.seasonId, seasonId)).for("update").limit(1);
  const rows = await tx.select().from(rosterFencers).where(eq(rosterFencers.seasonId, seasonId));
  return { season, meta, rows };
}

const touch = (tx: Tx, actor: SessionUser, seasonId: string, extra: Partial<typeof rosterSeasons.$inferInsert> = {}) =>
  tx
    .update(rosterSeasons)
    .set({ ...extra, version: sql`${rosterSeasons.version} + 1` as unknown as number, updatedBy: actor.id, updatedAt: sql`now()` as unknown as string })
    .where(eq(rosterSeasons.seasonId, seasonId));

const values = (f: FencerInput) => ({ name: f.name, classYear: f.year, weapons: f.weapons, team: f.team });

function assertNewName(rows: Row[], f: FencerInput, exceptId?: string) {
  if (rows.some((r) => r.id !== exceptId && nameKey(r.name, r.team) === nameKey(f.name, f.team))) {
    throw new AppError(409, "duplicate_name", "That name is already on this team's roster. Edit the existing entry, or add a middle initial to tell two fencers apart.");
  }
}

export async function addFencer(actor: SessionUser, seasonId: unknown, input: unknown): Promise<CoachFencer> {
  const d = fencerInputSchema.parse(input);
  return rosterTx(async (tx) => {
    const { season, rows } = await lockRoster(tx, seasonId);
    assertNewName(rows, d);
    const [row] = await tx.insert(rosterFencers).values({ seasonId: season.id, ...values(d) }).returning();
    await touch(tx, actor, season.id);
    await audit(tx, actor.id, "roster.added", { count: 1 });
    return toFencer(row);
  });
}

async function findFencer(tx: Tx, id: string, baseVersion: unknown) {
  if (!isUuid(id)) throw notFound("That fencer is no longer on the roster.");
  const [ref] = await tx.select({ seasonId: rosterFencers.seasonId }).from(rosterFencers).where(eq(rosterFencers.id, id)).limit(1);
  if (!ref) throw notFound("That fencer is no longer on the roster.");
  const { rows } = await lockRoster(tx, ref.seasonId);
  const cur = rows.find((r) => r.id === id);
  if (!cur) throw notFound("That fencer is no longer on the roster.");
  if (cur.version !== baseVersion) throw new ConflictError({ fencer: toFencer(cur) }, "Another coach changed this entry since you opened it.");
  return { cur, rows };
}

export async function updateFencer(actor: SessionUser, id: string, body: { baseVersion?: unknown; fencer?: unknown }): Promise<CoachFencer> {
  const d = fencerInputSchema.parse(body.fencer);
  return rosterTx(async (tx) => {
    const { cur, rows } = await findFencer(tx, id, body.baseVersion);
    assertNewName(rows, d, id);
    const [row] = await tx.update(rosterFencers).set({ ...values(d), version: cur.version + 1 }).where(eq(rosterFencers.id, id)).returning();
    await touch(tx, actor, cur.seasonId);
    await audit(tx, actor.id, "roster.updated", { count: 1 });
    return toFencer(row);
  });
}

export async function removeFencer(actor: SessionUser, id: string, baseVersion: unknown): Promise<void> {
  await rosterTx(async (tx) => {
    const { cur } = await findFencer(tx, id, baseVersion);
    await tx.delete(rosterFencers).where(and(eq(rosterFencers.id, id), eq(rosterFencers.version, cur.version)));
    await touch(tx, actor, cur.seasonId);
    await audit(tx, actor.id, "roster.removed", { count: 1 });
  });
}

export type ImportMode = "merge" | "replace";
export interface RosterImportRow extends ParsedRow {
  /** What saving does with this row. */
  action: "add" | "update" | "same" | "skip";
}
export interface RosterImportPlan {
  mode: ImportMode;
  /** Send this back when saving: a roster changed in between is refused. */
  baseVersion: number;
  rows: RosterImportRow[];
  ignoredColumns: string[];
  /** Fencers on the roster now who aren't in the list ("replace" removes them). */
  removed: Array<{ id: string; name: string }>;
  counts: { add: number; update: number; same: number; skip: number; remove: number };
}

const MAX_ROSTER_TEXT = 200_000;

/** Previews or saves an uploaded list. Rows with problems are skipped, never guessed. */
export async function importRoster(
  actor: SessionUser,
  body: { seasonId?: unknown; text?: unknown; mode?: unknown; dryRun?: unknown; baseVersion?: unknown },
): Promise<{ plan: RosterImportPlan; saved: boolean }> {
  const { text, mode } = body;
  if (typeof text !== "string" || !text.trim()) throw badRequest("Paste a list or choose a file first.");
  if (text.length > MAX_ROSTER_TEXT) throw new AppError(413, "too_large", "This list is too long for a roster.");
  if (mode !== "merge" && mode !== "replace") throw badRequest("Choose “add and update” or “replace”.");
  const dryRun = body.dryRun !== false;

  return rosterTx(async (tx) => {
    const { season, meta, rows: current } = await lockRoster(tx, body.seasonId);
    const parsed = parseRoster(text, { seasonEndYear: Number(season.endDate.slice(0, 4)) });
    if (parsed.rows.length > 300) throw new AppError(413, "too_large", "A roster can have up to 300 rows.");
    const byKey = new Map(current.map((r) => [nameKey(r.name, r.team), r]));
    const kept = new Set<string>();
    const add: FencerInput[] = [];
    const update: Array<{ row: Row; next: FencerInput }> = [];

    const rows: RosterImportRow[] = parsed.rows.map((p) => {
      const clean = { ...p, name: sanitizeLine(p.name) };
      if (p.errors.length || !p.team) return { ...clean, action: "skip" };
      const next = fencerInputSchema.parse({ name: p.name, year: p.year, weapons: p.weapons, team: p.team });
      const cur = byKey.get(nameKey(next.name, next.team));
      if (!cur) {
        add.push(next);
        return { ...clean, action: "add" };
      }
      kept.add(cur.id);
      // A blank year in the list never erases a year that is already on the roster.
      const merged: FencerInput = { ...next, year: next.year ?? (cur.classYear as ClassYear | null) };
      const same = cur.name === merged.name && cur.classYear === merged.year && cur.weapons.join() === merged.weapons.join();
      if (!same) update.push({ row: cur, next: merged });
      return { ...clean, year: merged.year, action: same ? "same" : "update" };
    });
    const missing = current.filter((r) => !kept.has(r.id));
    const removed = mode === "replace" ? missing.map((r) => ({ id: r.id, name: r.name })) : [];
    const n = (a: RosterImportRow["action"]) => rows.filter((r) => r.action === a).length;
    const plan: RosterImportPlan = { mode, baseVersion: meta.version, rows, ignoredColumns: parsed.ignoredColumns, removed, counts: { add: n("add"), update: n("update"), same: n("same"), skip: n("skip"), remove: removed.length } };
    if (dryRun) return { plan, saved: false };

    if (body.baseVersion !== meta.version) throw new ConflictError({}, "The roster changed since this preview. Check the list again.");
    if (!add.length && !update.length && !kept.size) throw badRequest("There is nothing to save in this list.");
    for (const r of removed) await tx.delete(rosterFencers).where(eq(rosterFencers.id, r.id));
    if (add.length) await tx.insert(rosterFencers).values(add.map((f) => ({ seasonId: season.id, ...values(f) })));
    for (const u of update) await tx.update(rosterFencers).set({ ...values(u.next), version: u.row.version + 1 }).where(eq(rosterFencers.id, u.row.id));
    await touch(tx, actor, season.id);
    await audit(tx, actor.id, "roster.imported", { mode, ...plan.counts });
    return { plan, saved: true };
  });
}

/** Shows or hides a season's roster on the public site. */
export async function setRosterPublished(actor: SessionUser, body: { seasonId?: unknown; published?: unknown; baseVersion?: unknown }): Promise<CoachRoster> {
  if (typeof body.published !== "boolean") throw badRequest("Choose publish or unpublish.");
  const publish = body.published;
  return rosterTx(async (tx) => {
    const { season, meta, rows } = await lockRoster(tx, body.seasonId);
    // Publishing checks the version, so nobody publishes a list they haven't seen. Taking it down is always allowed.
    if (publish && body.baseVersion !== meta.version) throw new ConflictError({}, "The roster changed since you opened this page. Look it over, then publish.");
    if (publish && !rows.length) throw badRequest("Add fencers before publishing the roster.");
    await touch(tx, actor, season.id, { publishedAt: publish ? (sql`now()` as unknown as string) : null });
    await audit(tx, actor.id, publish ? "roster.published" : "roster.unpublished", { count: rows.length });
    return getRoster(season.id, tx);
  });
}
