import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDb, type DbOrTx, type Tx } from "@/server/db";
import {
  competitionSyncItems,
  competitionSyncRuns,
  events,
  locations,
  logicalEvents,
  seasons,
  teamSettings,
  trackBaselines,
  tracks,
} from "@/server/db/schema";
import { AppError, badRequest, forbidden } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import { eventDocSchema, type EventDoc } from "@/lib/schemas";
import type { PublicEvent } from "@/lib/projection";
import type { SyncFieldChange, SyncItemReport, SyncRunSummary, SyncSourceEvent } from "@/lib/competitionTypes";
import {
  detailsUrl,
  nameTokens,
  parseEventDetails,
  parseScheduleCards,
  parseSelectedSeasonYear,
  scheduleSourceFromUrl,
  toSourceEvent,
  type EventDetails,
} from "@/lib/competitionParse";
import { addMinutesToTime, diffDays, formatClock, formatDateMedium, minutesBetween, todayInTimeZone } from "@/lib/dates";
import { audit } from "@/server/audit";
import { loadProjectionCtx, projectDoc, type ProjectionCtx } from "@/server/live/project";
import { bumpGeneration, liveRow, lockSeason, logLive, writeLive, type SeasonRow } from "@/server/live/store";
import { createEventTx, rowToDoc, saveEventTx, setBaselines, type EventRow } from "./events";
import { getSettings } from "./settings";

/**
 * COMPETITION SYNC — keeps meets and tournaments in line with the athletic
 * department's official schedule (DigitalSports team page + LeagueMinder
 * "Game Info"). The official site owns the logistics: date, start time,
 * venue/address, home/away, opponent, Boys/Girls, status (canceled/postponed),
 * official notes and the BUS DEPARTURE TIME. Coaches own everything else
 * (titles, announcements, report/return times they add, private notes).
 *
 * - First time a competition is seen it is linked to a matching existing event
 *   (same date — or its "rescheduled from" date — and a matching opponent/title),
 *   otherwise it is added to every planning track of its season.
 * - Afterwards only fields that CHANGED on the official site are applied, so a
 *   coach's own edit is never overwritten unless the official value changes again.
 * - Changes go to every track's working copy and, for published events, straight
 *   to the public schedule with a short "Updated" notice (logistics only — draft
 *   practice-plan edits are never published by the sync). New competitions are
 *   published automatically when auto-publish is on.
 */

export type Fetcher = (url: string) => Promise<string>;

const USER_AGENT = "GL-Fencing-Planner/1.0 (team schedule sync)";

const defaultFetcher: Fetcher = async (url) => {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return res.text();
};

let testFetcher: Fetcher | null = null;
/** Tests replace the network with fixtures. */
export function setCompetitionFetcherForTests(f: Fetcher | null) {
  testFetcher = f;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** Reads the official schedule (list + every Game Info page). Network only — no database writes. */
export async function fetchOfficialSchedule(url: string, opts: { teamName: string; today: string; fetcher?: Fetcher }) {
  const fetcher = opts.fetcher ?? testFetcher ?? defaultFetcher;
  const src = scheduleSourceFromUrl(url);
  if (!src) throw badRequest("The official schedule link must be an https DigitalSports team page, e.g. https://wearegl.digitalsports.com/team/coed-fencing/?ds_menu=schedule");
  const warnings: string[] = [];
  let listHtml = await fetcher(src.listUrl);
  let cards = parseScheduleCards(listHtml);
  if (cards.length === 0) {
    listHtml = await fetcher(src.pageUrl);
    cards = parseScheduleCards(listHtml);
  }
  if (cards.length === 0) throw new AppError(502, "no_schedule", "No competitions were found on the official schedule page. The page layout may have changed.");
  const seasonStartYear = parseSelectedSeasonYear(listHtml) ?? (Number(opts.today.slice(5, 7)) >= 8 ? Number(opts.today.slice(0, 4)) : Number(opts.today.slice(0, 4)) - 1);
  const details = await mapLimit(cards, 4, async (c): Promise<EventDetails | null> => {
    try {
      const d = parseEventDetails(await fetcher(detailsUrl(c.eventId, c.schoolId)));
      return Object.keys(d.fields).length ? d : null;
    } catch (e) {
      warnings.push(`Could not read Game Info for event ${c.eventId}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  });
  const seen = new Set<string>();
  const list: SyncSourceEvent[] = [];
  cards.forEach((c, i) => {
    const ev = toSourceEvent(c, details[i], { seasonStartYear, ourSchool: opts.teamName, host: src.host });
    if (!ev || seen.has(ev.externalId)) return;
    seen.add(ev.externalId);
    if (ev.busDepart && ev.startTime && ev.busDepart > ev.startTime && minutesBetween(ev.startTime, ev.busDepart) > 0) {
      warnings.push(`${labelOf(ev)} (${formatDateMedium(ev.date)}): the official bus departure (${formatClock(ev.busDepart)}) is after the start time (${formatClock(ev.startTime)}). Check the athletics site.`);
    }
    list.push(ev);
  });
  return { source: src.pageUrl, events: list.sort((a, b) => (a.date + (a.startTime ?? "")).localeCompare(b.date + (b.startTime ?? ""))), warnings };
}

export function labelOf(s: Pick<SyncSourceEvent, "eventTitle" | "opponent" | "homeAway">): string {
  if (s.eventTitle && s.opponent) return `${s.eventTitle} (${s.homeAway === "home" ? "vs" : "at"} ${s.opponent})`;
  if (s.eventTitle) return s.eventTitle;
  if (s.opponent) return `${s.homeAway === "home" ? "vs" : s.homeAway === "away" ? "at" : "vs"} ${s.opponent}`;
  return "Competition";
}

// ---------------------------------------------------------------------------
// Field application
// ---------------------------------------------------------------------------
type Field = SyncFieldChange["field"] | "url";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function matchLocation(name: string, list: Array<{ id: string; name: string; shortName: string }>): { id: string; name: string } | null {
  const n = norm(name);
  if (!n) return null;
  const hit = list.find((l) => norm(l.name) === n || norm(l.shortName) === n);
  return hit ? { id: hit.id, name: hit.name } : null;
}

interface Values {
  date: string;
  startTime: string | null;
  location: string;
  address: string;
  busDepart: string | null;
  homeAway: string | null;
  opponent: string;
  status: string;
  teams: string;
  notes: string;
  title: string;
}

function docValues(d: EventDoc, locName: (id: string | null) => string): Values {
  return {
    date: d.date,
    startTime: d.startTime,
    location: d.locationId ? locName(d.locationId) : d.locationNote,
    address: d.meet?.address ?? "",
    busDepart: d.meet?.busDepart ?? null,
    homeAway: d.meet?.homeAway ?? null,
    opponent: d.meet?.opponent ?? "",
    status: d.status === "canceled" ? "canceled" : "scheduled",
    teams: d.meet?.teams ?? "both",
    notes: d.meet?.officialNotes ?? "",
    title: d.title,
  };
}

function payloadValues(p: PublicEvent): Values {
  return {
    date: p.date,
    startTime: p.startTime,
    location: p.location ? p.location.name : p.locationNote,
    address: p.meet?.address ?? "",
    busDepart: p.meet?.busDepart ?? null,
    homeAway: p.meet?.homeAway ?? null,
    opponent: p.meet?.opponent ?? "",
    status: p.status,
    teams: p.meet?.teams ?? "both",
    notes: p.meet?.officialNotes ?? "",
    title: p.title,
  };
}

function sourceValues(s: SyncSourceEvent): Values {
  return {
    date: s.date,
    startTime: s.startTime,
    location: s.locationName,
    address: s.address,
    busDepart: s.busDepart,
    homeAway: s.homeAway,
    opponent: s.opponent,
    status: s.canceled ? "canceled" : "scheduled",
    teams: s.teams,
    notes: s.notes,
    title: s.eventTitle,
  };
}

const VALUE_FIELDS: Array<Exclude<Field, "url">> = ["date", "startTime", "location", "address", "busDepart", "homeAway", "opponent", "status", "teams", "notes"];
const TEXT_FIELDS = new Set<string>(["location", "address", "opponent", "notes", "title"]);
/** Same value? Text fields ignore punctuation/case ("St. Benedict’s" = "St. Benedict's", "–" = "-"). */
const sameValue = (f: string, a: string | null, b: string | null) => (TEXT_FIELDS.has(f) ? norm(a ?? "") === norm(b ?? "") : (a ?? null) === (b ?? null));

/**
 * Which fields to apply.
 *  - first link: every official value that is present (cancellations only one-way: never un-cancel a coach's cancellation),
 *  - afterwards: only the fields whose OFFICIAL value changed since the last sync.
 */
function fieldsToApply(prev: SyncSourceEvent | null, next: SyncSourceEvent, current: Values | null): Field[] {
  const out: Field[] = [];
  const n = sourceValues(next);
  if (!prev) {
    if (!current) return [...VALUE_FIELDS, "url"];
    for (const f of VALUE_FIELDS) {
      const v = n[f];
      if (f === "busDepart" && !v) continue;
      if ((f === "opponent" || f === "location" || f === "address" || f === "notes") && !v) continue;
      if (f === "homeAway" && !v) continue;
      if (f === "teams" && v === "both") continue;
      if (f === "status" && v !== "canceled") continue;
      if (!sameValue(f, v, current[f])) out.push(f);
    }
    out.push("url");
    return out;
  }
  const p = sourceValues(prev);
  for (const f of VALUE_FIELDS) if (!sameValue(f, p[f], n[f])) out.push(f);
  if (prev.url !== next.url) out.push("url");
  return out;
}

function patchDoc(d: EventDoc, fields: Field[], s: SyncSourceEvent, loc: { id: string; name: string } | null): EventDoc {
  const next: EventDoc = {
    ...d,
    meet: d.meet
      ? { ...d.meet }
      : { opponent: "", homeAway: null, reportTime: null, busDepart: null, busReturn: null, address: "", details: "", teams: "both", officialNotes: "", officialUrl: null },
  };
  const m = next.meet!;
  for (const f of fields) {
    switch (f) {
      case "date":
        next.date = s.date;
        break;
      case "startTime":
        if (next.startTime && next.endTime && s.startTime) {
          const len = minutesBetween(next.startTime, next.endTime);
          next.endTime = len > 0 ? addMinutesToTime(s.startTime, len) : next.endTime;
        } else if (!s.startTime) next.endTime = null;
        next.startTime = s.startTime;
        break;
      case "location":
        next.locationId = loc?.id ?? null;
        next.locationNote = loc ? "" : s.locationName;
        break;
      case "address":
        m.address = s.address;
        break;
      case "busDepart":
        m.busDepart = s.busDepart;
        break;
      case "homeAway":
        m.homeAway = s.homeAway;
        break;
      case "opponent":
        m.opponent = s.opponent;
        break;
      case "status":
        next.status = s.canceled ? "canceled" : "scheduled";
        next.cancelReason = s.canceled ? `${s.status} (official schedule)` : "";
        break;
      case "teams":
        m.teams = s.teams;
        break;
      case "notes":
        m.officialNotes = s.notes;
        break;
      case "url":
        m.officialUrl = s.url;
        break;
      case "title":
        next.title = s.eventTitle;
        break;
    }
  }
  if (next.endTime && next.startTime && next.endTime <= next.startTime) next.endTime = null;
  return next;
}

function patchPayload(p: PublicEvent, fields: Field[], s: SyncSourceEvent, loc: { id: string; name: string } | null, ctx: ProjectionCtx): PublicEvent {
  const next: PublicEvent = {
    ...p,
    meet: p.meet ? { ...p.meet } : { opponent: "", homeAway: null, reportTime: null, busDepart: null, busReturn: null, address: "", details: "" },
  };
  const m = next.meet!;
  for (const f of fields) {
    switch (f) {
      case "date":
        next.date = s.date;
        break;
      case "startTime":
        if (next.startTime && next.endTime && s.startTime) {
          const len = minutesBetween(next.startTime, next.endTime);
          next.endTime = len > 0 ? addMinutesToTime(s.startTime, len) : next.endTime;
        } else if (!s.startTime) next.endTime = null;
        next.startTime = s.startTime;
        break;
      case "location": {
        const pl = loc ? ctx.locations.get(loc.id) : null;
        next.location = pl ? { ...pl } : null;
        next.locationNote = pl ? "" : s.locationName;
        break;
      }
      case "address":
        m.address = s.address;
        break;
      case "busDepart":
        m.busDepart = s.busDepart;
        break;
      case "homeAway":
        m.homeAway = s.homeAway;
        break;
      case "opponent":
        m.opponent = s.opponent;
        break;
      case "status":
        next.status = s.canceled ? "canceled" : "scheduled";
        next.cancelReason = s.canceled ? `${s.status} (official schedule)` : "";
        break;
      case "teams":
        if (s.teams === "both") delete m.teams;
        else m.teams = s.teams;
        break;
      case "notes":
        if (s.notes) m.officialNotes = s.notes;
        else delete m.officialNotes;
        break;
      case "url":
        m.officialUrl = s.url;
        break;
    }
  }
  if (next.endTime && next.startTime && next.endTime <= next.startTime) next.endTime = null;
  return next;
}

function noticeFor(fields: Field[], s: SyncSourceEvent): string | null {
  const parts: string[] = [];
  if (fields.includes("date")) parts.push(`now ${formatDateMedium(s.date)}`);
  if (fields.includes("startTime") && s.startTime) parts.push(`starts ${formatClock(s.startTime)}`);
  if (fields.includes("location") && s.locationName) parts.push(`at ${s.locationName}`);
  if (fields.includes("busDepart")) parts.push(s.busDepart ? `bus departs ${formatClock(s.busDepart)}` : "bus time removed");
  if (fields.includes("status") && !s.canceled) parts.push("back on");
  if (!parts.length) return null;
  return `Updated from the official schedule: ${parts.join(" · ")}`.slice(0, 280);
}

function newEventDoc(s: SyncSourceEvent, loc: { id: string; name: string } | null): EventDoc {
  return eventDocSchema.parse({
    kind: s.kind,
    date: s.date,
    startTime: s.startTime,
    endTime: null,
    title: s.eventTitle,
    confirmation: "confirmed",
    status: s.canceled ? "canceled" : "scheduled",
    cancelReason: s.canceled ? `${s.status} (official schedule)` : "",
    locationId: loc?.id ?? null,
    locationNote: loc ? "" : s.locationName,
    targetMinutes: 0,
    meet: {
      opponent: s.opponent,
      homeAway: s.homeAway,
      reportTime: null,
      busDepart: s.busDepart,
      busReturn: null,
      address: s.address,
      details: "",
      teams: s.teams,
      officialNotes: s.notes,
      officialUrl: s.url,
    },
    blocks: [],
  });
}

// ---------------------------------------------------------------------------
// Matching an official competition to an existing event
// ---------------------------------------------------------------------------
interface Candidate {
  logicalId: string;
  date: string;
  kind: string;
  tokens: Set<string>;
}

function scoreCandidate(s: SyncSourceEvent, c: Candidate): number {
  const want = new Set([...nameTokens(s.opponent), ...nameTokens(s.eventTitle)]);
  let score = 0;
  for (const t of want) if (c.tokens.has(t)) score++;
  if (c.kind === s.kind) score += 0.25;
  if (c.date === s.date) score += 0.5;
  return score;
}

// ---------------------------------------------------------------------------
// The sync run
// ---------------------------------------------------------------------------
class DryRun extends Error {
  constructor(public summary: SyncRunSummary) {
    super("dry run");
  }
}

export interface SyncResult {
  runId: string;
  status: "ok" | "error" | "preview" | "skipped";
  summary: SyncRunSummary | null;
  error: string | null;
}

/** Claims a run slot; null when another run is too recent (auto/cron) — never blocks a manual run. */
async function claimRun(trigger: "manual" | "cron" | "auto", actor: SessionUser | null, dryRun: boolean): Promise<string | null> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('glf-competition-sync-claim'))`);
    if (trigger !== "manual") {
      const recent = await tx
        .select({ id: competitionSyncRuns.id, status: competitionSyncRuns.status, startedAt: competitionSyncRuns.startedAt })
        .from(competitionSyncRuns)
        .where(and(gt(competitionSyncRuns.startedAt, sql`now() - interval '20 hours'`), ne(competitionSyncRuns.status, "preview")))
        .orderBy(desc(competitionSyncRuns.startedAt))
        .limit(5);
      const blocking = recent.find((r) => r.status !== "error" || Date.now() - new Date(r.startedAt).getTime() < 60 * 60_000);
      if (blocking) return null;
    }
    const [run] = await tx
      .insert(competitionSyncRuns)
      .values({ trigger, userId: actor?.id ?? null, status: dryRun ? "preview" : "running" })
      .returning({ id: competitionSyncRuns.id });
    return run.id;
  });
}

export async function runCompetitionSync(
  actor: SessionUser | null,
  opts: { trigger: "manual" | "cron" | "auto"; dryRun?: boolean; fetcher?: Fetcher } = { trigger: "manual" },
): Promise<SyncResult> {
  const settings = await getSettings();
  if (!settings.competitionSourceUrl) throw badRequest("Add the official schedule link first (Competitions → Settings).");
  const dryRun = !!opts.dryRun;
  const runId = await claimRun(opts.trigger, actor, dryRun);
  if (!runId) return { runId: "", status: "skipped", summary: null, error: null };
  const today = todayInTimeZone(settings.timezone);
  let summary: SyncRunSummary | null = null;
  try {
    const fetched = await fetchOfficialSchedule(settings.competitionSourceUrl, { teamName: settings.teamName, today, fetcher: opts.fetcher });
    try {
      summary = await getDb().transaction((tx) => applySync(tx, actor, fetched, { autoPublish: settings.competitionAutoPublish, dryRun, today, timezone: settings.timezone }));
    } catch (e) {
      if (e instanceof DryRun) summary = e.summary;
      else throw e;
    }
    await getDb()
      .update(competitionSyncRuns)
      .set({ status: dryRun ? "preview" : "ok", finishedAt: sql`now()`, summary })
      .where(eq(competitionSyncRuns.id, runId));
    return { runId, status: dryRun ? "preview" : "ok", summary, error: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await getDb()
      .update(competitionSyncRuns)
      .set({ status: "error", finishedAt: sql`now()`, error: message.slice(0, 1000) })
      .where(eq(competitionSyncRuns.id, runId));
    if (opts.trigger === "manual") throw e instanceof AppError ? e : new AppError(502, "sync_failed", `Could not read the official schedule: ${message}`);
    return { runId, status: "error", summary: null, error: message };
  }
}

async function applySync(
  tx: Tx,
  actor: SessionUser | null,
  fetched: { source: string; events: SyncSourceEvent[]; warnings: string[] },
  opts: { autoPublish: boolean; dryRun: boolean; today: string; timezone: string },
): Promise<SyncRunSummary> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('glf-competition-sync'))`);
  const items = await tx.select().from(competitionSyncItems);
  const itemByExt = new Map(items.map((i) => [i.externalId, i]));
  const linkedLogical = new Set(items.map((i) => i.logicalId).filter(Boolean) as string[]);
  const allSeasons = await tx.select().from(seasons).orderBy(asc(seasons.startDate));
  const realSeasons = allSeasons.filter((s) => !s.isDemo);
  const locs = await tx.select({ id: locations.id, name: locations.name, shortName: locations.shortName }).from(locations);
  const locName = (id: string | null) => (id ? locs.find((l) => l.id === id)?.name ?? "" : "");
  const ctx = await loadProjectionCtx(tx);
  const report: SyncItemReport[] = [];
  const warnings = [...fetched.warnings];

  const seasonFor = (date: string) =>
    realSeasons.find((s) => s.startDate <= date && s.endDate >= date) ??
    realSeasons
      .map((s) => ({ s, d: Math.min(Math.abs(diffDays(s.startDate, date)), Math.abs(diffDays(s.endDate, date))) }))
      .filter((x) => x.d <= 45)
      .sort((a, b) => a.d - b.d)[0]?.s ??
    null;

  // Lock every season touched (in id order: no deadlocks with publishing).
  const touched = new Map<string, SeasonRow>();
  for (const id of [...new Set(fetched.events.map((e) => seasonFor(e.date)?.id).filter(Boolean) as string[])].sort()) {
    touched.set(id, await lockSeason(tx, id));
  }
  const gens = new Map<string, number>();
  const genFor = async (season: SeasonRow) => {
    if (!gens.has(season.id)) gens.set(season.id, await bumpGeneration(tx, season));
    return gens.get(season.id)!;
  };
  const liveChanges = new Map<string, number>();

  for (const s of fetched.events) {
    const season = seasonFor(s.date);
    const label = labelOf(s);
    if (!season) {
      report.push({ externalId: s.externalId, url: s.url, label, date: s.date, action: "skipped", changes: [], logicalId: null, published: false, note: "No season covers this date." });
      continue;
    }
    const seasonRow = touched.get(season.id)!;
    const seasonTracks = await tx.select().from(tracks).where(and(eq(tracks.seasonId, season.id), isNull(tracks.deletedAt))).orderBy(asc(tracks.sortOrder));
    const item = itemByExt.get(s.externalId) ?? null;

    // ---- which logical event is this?
    let logicalId: string | null = null;
    if (item?.logicalId) {
      const [le] = await tx.select().from(logicalEvents).where(eq(logicalEvents.id, item.logicalId)).limit(1);
      if (le && le.seasonId === season.id) logicalId = le.id;
    }
    let linkedNow = false;
    if (!logicalId) {
      const dates = [...new Set([s.date, s.rescheduledFrom, item?.source.date].filter(Boolean) as string[])];
      const rows = await tx
        .select({ logicalId: events.logicalId, date: events.date, kind: events.kind, title: events.title, content: events.content })
        .from(events)
        .innerJoin(tracks, eq(tracks.id, events.trackId))
        .where(and(eq(tracks.seasonId, season.id), isNull(events.deletedAt), isNull(tracks.deletedAt), inArray(events.date, dates), inArray(events.kind, ["meet", "tournament"])));
      const byLogical = new Map<string, Candidate>();
      for (const r of rows) {
        if (linkedLogical.has(r.logicalId)) continue;
        const meet = (r.content as { meet?: { opponent?: string } | null }).meet;
        const c = byLogical.get(r.logicalId) ?? { logicalId: r.logicalId, date: r.date, kind: r.kind, tokens: new Set<string>() };
        for (const t of [...nameTokens(r.title), ...nameTokens(meet?.opponent)]) c.tokens.add(t);
        byLogical.set(r.logicalId, c);
      }
      const cands = [...byLogical.values()].map((c) => ({ c, score: scoreCandidate(s, c) })).sort((a, b) => b.score - a.score);
      const best = cands[0];
      const onDay = cands.filter((x) => x.c.date === s.date);
      if (best && best.score >= 1) logicalId = best.c.logicalId;
      else if (onDay.length === 1 && onDay[0].c.kind === s.kind) logicalId = onDay[0].c.logicalId;
      if (logicalId) {
        linkedNow = true;
        linkedLogical.add(logicalId);
      }
    }

    const live = logicalId ? await liveRow(tx, logicalId) : null;
    const variants: EventRow[] = logicalId
      ? await tx
          .select()
          .from(events)
          .where(and(eq(events.logicalId, logicalId), isNull(events.deletedAt), inArray(events.trackId, seasonTracks.map((t) => t.id).concat(["00000000-0000-0000-0000-000000000000"]))))
          .for("update")
      : [];
    const current: Values | null = live ? payloadValues(live.payload) : variants[0] ? docValues(rowToDoc(variants[0]), locName) : null;
    const prev = item?.logicalId && !linkedNow ? item.source : null;
    const isNew = !logicalId;
    const fields = isNew ? ([...VALUE_FIELDS, "url", "title"] as Field[]) : fieldsToApply(prev, s, current);
    const loc = matchLocation(s.locationName, locs);
    const after = sourceValues(s);
    const changes: SyncFieldChange[] = isNew
      ? []
      : (fields.filter((f) => f !== "url" && f !== "title") as Array<SyncFieldChange["field"]>)
          .map((f) => ({ field: f, before: current ? (current[f] as string | null) : null, after: after[f] as string | null }))
          .filter((c) => !sameValue(c.field, c.before, c.after));
    let published = !!live;

    if (isNew) {
      // ---- add to every planning track of the season (and publish when auto-publish is on)
      const doc = newEventDoc(s, loc);
      let newLogical: string | null = null;
      for (const t of seasonTracks) {
        const row = await createEventTx(tx, actor, doc, { trackId: t.id, logicalId: newLogical, action: "sync", summary: "Added from the official athletics schedule", externalRef: null });
        newLogical = row.logicalId;
      }
      logicalId = newLogical;
      if (logicalId && opts.autoPublish) {
        const gen = await genFor(seasonRow);
        const payload = projectDoc(ctx, { logicalId, timezone: opts.timezone, doc, publishedAt: new Date().toISOString() });
        await writeLive(tx, seasonRow, gen, { logicalId, payload, locationId: doc.locationId, snapshot: doc }, { action: "competition-sync", actor });
        for (const t of seasonTracks) await setBaselines(tx, t.id, [logicalId], gen);
        liveChanges.set(season.id, (liveChanges.get(season.id) ?? 0) + 1);
        published = true;
      }
    } else if (fields.length) {
      // ---- patch every track's working copy (only the official fields)
      const docChanged = new Map<string, boolean>();
      for (const v of variants) {
        const before = rowToDoc(v);
        const next = patchDoc(before, fields, s, loc);
        if (JSON.stringify(next) === JSON.stringify(before)) continue;
        await saveEventTx(tx, actor, v.id, null, next, {
          action: "sync",
          summary: `Updated from the official athletics schedule${changes.length ? `: ${changes.map((c) => c.field).join(", ")}` : ""}`,
        });
        docChanged.set(v.trackId, true);
      }
      // ---- and the public schedule (logistics only; draft practice edits never ride along)
      if (live) {
        const nextPayload = patchPayload(live.payload, fields, s, loc, ctx);
        if (JSON.stringify(nextPayload) !== JSON.stringify(live.payload)) {
          const prevGen = (await tx.select({ g: logicalEvents.liveGeneration }).from(logicalEvents).where(eq(logicalEvents.id, logicalId!)).limit(1))[0]?.g ?? 0;
          const gen = await genFor(seasonRow);
          const notice = noticeFor(fields, s);
          nextPayload.publishedAt = new Date().toISOString();
          if (notice) nextPayload.notice = { at: nextPayload.publishedAt, text: notice };
          await writeLive(
            tx,
            seasonRow,
            gen,
            { logicalId: logicalId!, payload: nextPayload, sourceRowId: live.sourceRowId, sourceTrackId: live.sourceTrackId, sourceVersion: live.sourceVersion, locationId: fields.includes("location") ? loc?.id ?? null : live.locationId },
            { action: "competition-sync", actor },
          );
          // Tracks that matched live before keep matching it: they got the same fields.
          for (const t of seasonTracks) {
            const [b] = await tx
              .select({ g: trackBaselines.seenGeneration })
              .from(trackBaselines)
              .where(and(eq(trackBaselines.trackId, t.id), eq(trackBaselines.logicalId, logicalId!)))
              .limit(1);
            if ((b?.g ?? t.baselineGeneration) >= prevGen) await setBaselines(tx, t.id, [logicalId!], gen);
          }
          liveChanges.set(season.id, (liveChanges.get(season.id) ?? 0) + 1);
        }
      }
    }

    const action: SyncItemReport["action"] = isNew ? "new" : linkedNow ? "linked" : changes.length ? "updated" : "unchanged";
    report.push({ externalId: s.externalId, url: s.url, label, date: s.date, action, changes, logicalId, published });
    await tx
      .insert(competitionSyncItems)
      .values({ externalId: s.externalId, seasonId: season.id, logicalId, source: s, autoPublished: isNew && opts.autoPublish, lastChangedAt: changes.length || isNew ? sql`now()` : null })
      .onConflictDoUpdate({
        target: competitionSyncItems.externalId,
        set: {
          seasonId: season.id,
          logicalId,
          source: s,
          lastSeenAt: sql`now()`,
          missingSince: null,
          ...(changes.length ? { lastChangedAt: sql`now()` } : {}),
        },
      });
  }

  // ---- competitions that disappeared from the official schedule (reported, never deleted automatically)
  const seenExt = new Set(fetched.events.map((e) => e.externalId));
  for (const it of items) {
    if (seenExt.has(it.externalId)) continue;
    if (it.source.date < opts.today) continue;
    report.push({ externalId: it.externalId, url: it.source.url, label: labelOf(it.source), date: it.source.date, action: "missing", changes: [], logicalId: it.logicalId, published: false, note: "No longer listed on the official schedule — cancel or delete it here if it was dropped." });
    if (!it.missingSince) await tx.update(competitionSyncItems).set({ missingSince: sql`now()` }).where(eq(competitionSyncItems.externalId, it.externalId));
  }

  for (const [seasonId, count] of liveChanges) {
    await logLive(tx, touched.get(seasonId)!, {
      action: "competition-sync",
      actor,
      publicNote: "Competition schedule updated from the athletic department",
      count,
      details: { source: fetched.source },
    });
  }

  const counts = { new: 0, linked: 0, updated: 0, unchanged: 0, missing: 0, skipped: 0 };
  for (const r of report) counts[r.action]++;
  const summary: SyncRunSummary = {
    source: fetched.source,
    fetchedAt: new Date().toISOString(),
    found: fetched.events.length,
    counts,
    items: report.sort((a, b) => a.date.localeCompare(b.date)),
    warnings,
    applied: !opts.dryRun,
  };
  if (opts.dryRun) throw new DryRun(summary);
  await audit(tx, actor?.id ?? null, "competitions.synced", { counts, live: [...liveChanges.values()].reduce((a, b) => a + b, 0) });
  return summary;
}

// ---------------------------------------------------------------------------
// Status, settings, background triggers
// ---------------------------------------------------------------------------
export async function competitionStatus(db: DbOrTx = getDb()) {
  const [settings] = await db.select({ url: teamSettings.competitionSourceUrl, autoPublish: teamSettings.competitionAutoPublish }).from(teamSettings).limit(1);
  const runs = await db.select().from(competitionSyncRuns).orderBy(desc(competitionSyncRuns.startedAt)).limit(10);
  const items = await db.select().from(competitionSyncItems).orderBy(asc(sql`${competitionSyncItems.source}->>'date'`));
  const lastOk = runs.find((r) => r.status === "ok") ?? null;
  return {
    sourceUrl: settings?.url ?? "",
    autoPublish: settings?.autoPublish ?? true,
    lastRun: runs[0] ?? null,
    lastSuccess: lastOk,
    runs: runs.map((r) => ({ id: r.id, startedAt: r.startedAt, finishedAt: r.finishedAt, status: r.status, trigger: r.trigger, error: r.error, counts: r.summary?.counts ?? null })),
    items: items.map((i) => ({ externalId: i.externalId, logicalId: i.logicalId, source: i.source, lastSeenAt: i.lastSeenAt, lastChangedAt: i.lastChangedAt, missingSince: i.missingSince })),
    cronSecretConfigured: Boolean(process.env.CRON_SECRET),
  };
}

export async function updateCompetitionSettings(actor: SessionUser, input: { sourceUrl?: string; autoPublish?: boolean }) {
  if (actor.role !== "admin") throw forbidden("Only administrators can change the official schedule link.");
  const patch: Partial<typeof teamSettings.$inferInsert> = {};
  if (typeof input.sourceUrl === "string") {
    const url = input.sourceUrl.trim();
    if (url && !scheduleSourceFromUrl(url)) throw badRequest("Use the https DigitalSports team schedule link (…digitalsports.com/team/<team>/…).");
    patch.competitionSourceUrl = url;
  }
  if (typeof input.autoPublish === "boolean") patch.competitionAutoPublish = input.autoPublish;
  if (Object.keys(patch).length === 0) return;
  await getDb().update(teamSettings).set({ ...patch, updatedBy: actor.id, updatedAt: sql`now()` }).where(eq(teamSettings.id, 1));
  await audit(getDb(), actor.id, "competitions.settings", { ...input });
}

/** Called after coach page renders: runs the daily check if the last one is older than ~20 hours. */
export async function maybeAutoSync(): Promise<void> {
  try {
    const settings = await getSettings();
    if (!settings.competitionSourceUrl) return;
    const [recent] = await getDb()
      .select({ id: competitionSyncRuns.id })
      .from(competitionSyncRuns)
      .where(and(gt(competitionSyncRuns.startedAt, sql`now() - interval '20 hours'`), ne(competitionSyncRuns.status, "preview")))
      .limit(1);
    if (recent) return;
    await runCompetitionSync(null, { trigger: "auto" });
  } catch (e) {
    console.error("[competitions] automatic check failed", e instanceof Error ? e.message : e);
  }
}

/** Upcoming official competitions joined with what the team calendar shows (for the coach page). */
export function sourceLabel(s: SyncSourceEvent) {
  return labelOf(s);
}

export { matchLocation as _matchLocationForTests, fieldsToApply as _fieldsToApplyForTests };
