import "server-only";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/server/db";
import { eventResults, pageSections, posts, publicEvents, rosterFencers, rosterSeasons, seasons } from "@/server/db/schema";
import { todayInTimeZone } from "@/lib/dates";
import type { PublicEvent } from "@/lib/projection";
import { publicTitle } from "@/lib/meets";
import { homeUntilDate, isUrgentNow, type PostResponse, type PublicPost } from "@/lib/hub/posts";
import type { HubPage, PublicSection } from "@/lib/hub/pages";
import { compareFencers, type PublicFencer } from "@/lib/hub/roster";
import { TEAMS, type PublicResultEvent, type TeamResult } from "@/lib/hub/results";
import type { Weapon } from "@/lib/weapons";
import { isUuid } from "./ids";

/**
 * PUBLIC READ MODEL for the team hub (posts, results, roster, page sections).
 * Like services/public.ts, every query names the columns it reads and only
 * ever returns published content: posts with status "published", rosters a
 * coach has published, sections with the published switch on (never their
 * private notes), and results of events that are themselves public.
 */

const iso = (ts: string | null): string | null => (ts ? new Date(ts).toISOString() : null);

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------
const POST_COLUMNS = {
  id: posts.id,
  title: posts.title,
  message: posts.message,
  from: posts.fromGroup,
  section: posts.section,
  links: posts.links,
  responseKind: posts.responseKind,
  responseUrl: posts.responseUrl,
  respondBy: posts.respondBy,
  outcome: posts.outcome,
  urgentUntil: posts.urgentUntil,
  homeUntil: posts.homeUntil,
  publishedAt: posts.publishedAt,
  editedAt: posts.editedAt,
  eventId: publicEvents.logicalId,
  event: publicEvents.payload,
} as const;

type PostRow = {
  id: string;
  title: string;
  message: string;
  from: PublicPost["from"];
  section: PublicPost["section"];
  links: PublicPost["links"];
  responseKind: PostResponse["kind"] | null;
  responseUrl: string | null;
  respondBy: string | null;
  outcome: string;
  urgentUntil: string | null;
  homeUntil: string | null;
  publishedAt: string | null;
  editedAt: string | null;
  eventId: string | null;
  event: PublicEvent | null;
};

function toPublicPost(r: PostRow, timezone: string): PublicPost {
  const publishedAt = iso(r.publishedAt) ?? new Date(0).toISOString();
  return {
    id: r.id,
    title: r.title,
    message: r.message,
    from: r.from,
    section: r.section,
    links: r.links.map((l) => ({ label: l.label, url: l.url })),
    response: r.responseKind && r.responseUrl && r.respondBy ? { kind: r.responseKind, url: r.responseUrl, respondBy: r.respondBy } : null,
    outcome: r.outcome,
    urgentUntil: iso(r.urgentUntil),
    homeUntil: homeUntilDate({ homeUntil: r.homeUntil, publishedOn: todayInTimeZone(timezone, new Date(publishedAt)), eventDate: r.event?.date ?? null, respondBy: r.respondBy }),
    publishedAt,
    updatedAt: iso(r.editedAt),
    event: r.eventId && r.event ? { id: r.eventId, title: publicTitle(r.event) || "Event", date: r.event.date } : null,
  };
}

const selectPosts = (db: DbOrTx) => db.select(POST_COLUMNS).from(posts).leftJoin(publicEvents, eq(publicEvents.logicalId, posts.eventId));

/** Published posts, newest first. */
export async function getPublicPosts(timezone: string, opts: { section?: PublicPost["section"]; eventId?: string } = {}, db: DbOrTx = getDb()): Promise<PublicPost[]> {
  if (opts.eventId !== undefined && !isUuid(opts.eventId)) return [];
  const rows = await selectPosts(db)
    .where(and(eq(posts.status, "published"), opts.section ? eq(posts.section, opts.section) : undefined, opts.eventId ? eq(posts.eventId, opts.eventId) : undefined))
    .orderBy(desc(posts.publishedAt))
    .limit(500);
  return rows.map((r) => toPublicPost(r, timezone));
}

/** One published post (the /news/<id> link). Drafts and hidden posts don't exist for the public. */
export async function getPublicPost(id: string, timezone: string, db: DbOrTx = getDb()): Promise<PublicPost | null> {
  if (!isUuid(id)) return null;
  const [row] = await selectPosts(db).where(and(eq(posts.status, "published"), eq(posts.id, id))).limit(1);
  return row ? toPublicPost(row, timezone) : null;
}

export interface UrgentPost {
  id: string;
  title: string;
  until: string;
}

/** Posts whose urgent banner is on right now. */
export async function getUrgentPosts(now: Date = new Date(), db: DbOrTx = getDb()): Promise<UrgentPost[]> {
  const rows = await db
    .select({ id: posts.id, title: posts.title, urgentUntil: posts.urgentUntil })
    .from(posts)
    .where(and(eq(posts.status, "published"), isNotNull(posts.urgentUntil)))
    .orderBy(desc(posts.publishedAt))
    .limit(50);
  return rows.map((r) => ({ id: r.id, title: r.title, until: iso(r.urgentUntil)! })).filter((r) => isUrgentNow({ urgentUntil: r.until }, now));
}

// ---------------------------------------------------------------------------
// Page sections
// ---------------------------------------------------------------------------
export async function getPublicSections(page: HubPage, db: DbOrTx = getDb()): Promise<PublicSection[]> {
  return db
    .select({ key: pageSections.key, title: pageSections.title, body: pageSections.body, links: pageSections.links, videos: pageSections.videos, exercises: pageSections.exercises, diagrams: pageSections.diagrams })
    .from(pageSections)
    .where(and(eq(pageSections.page, page), eq(pageSections.published, true)))
    .orderBy(asc(pageSections.sortOrder), asc(pageSections.title));
}

export async function getPublicSection(page: HubPage, key: string, db: DbOrTx = getDb()): Promise<PublicSection | null> {
  return (await getPublicSections(page, db)).find((s) => s.key === key) ?? null;
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------
const RESULT_COLUMNS = {
  team: eventResults.team,
  glScore: eventResults.glScore,
  oppScore: eventResults.oppScore,
  saber: eventResults.saber,
  foil: eventResults.foil,
  epee: eventResults.epee,
  place: eventResults.place,
  fieldSize: eventResults.fieldSize,
  note: eventResults.note,
  links: eventResults.links,
} as const;

const byTeam = (a: TeamResult, b: TeamResult) => TEAMS.indexOf(a.team) - TEAMS.indexOf(b.team);

/** Results of published events, newest first, one entry per event. */
export async function getPublicResults(db: DbOrTx = getDb()): Promise<PublicResultEvent[]> {
  const rows = await db
    .select({ ...RESULT_COLUMNS, seasonId: publicEvents.seasonId, event: publicEvents.payload })
    .from(eventResults)
    .innerJoin(publicEvents, eq(publicEvents.logicalId, eventResults.logicalId))
    .orderBy(desc(publicEvents.date), desc(publicEvents.startTime));
  const out = new Map<string, PublicResultEvent>();
  for (const { seasonId, event, ...r } of rows) {
    if (event.status === "canceled") continue;
    let item = out.get(event.id);
    if (!item) {
      item = { id: event.id, seasonId, date: event.date, kind: event.kind, title: publicTitle(event), opponent: event.meet?.opponent ?? "", homeAway: event.meet?.homeAway ?? null, results: [] };
      out.set(event.id, item);
    }
    item.results.push(r);
  }
  for (const e of out.values()) e.results.sort(byTeam);
  return [...out.values()];
}

/** Team results of one event (the caller has already checked that the event is public). */
export async function getEventResults(id: string, db: DbOrTx = getDb()): Promise<TeamResult[]> {
  if (!isUuid(id)) return [];
  const rows = await db
    .select(RESULT_COLUMNS)
    .from(eventResults)
    .innerJoin(publicEvents, eq(publicEvents.logicalId, eventResults.logicalId))
    .where(eq(eventResults.logicalId, id));
  return rows.sort(byTeam);
}

// ---------------------------------------------------------------------------
// Roster
// ---------------------------------------------------------------------------
export interface RosterSeason {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

/** Seasons whose roster a coach has published, newest first. */
export async function getPublishedRosterSeasons(db: DbOrTx = getDb()): Promise<RosterSeason[]> {
  return db
    .select({ id: seasons.id, name: seasons.name, startDate: seasons.startDate, endDate: seasons.endDate })
    .from(rosterSeasons)
    .innerJoin(seasons, eq(seasons.id, rosterSeasons.seasonId))
    .where(isNotNull(rosterSeasons.publishedAt))
    .orderBy(desc(seasons.startDate));
}

/** A published roster; an unpublished one is always empty here. */
export async function getPublicRoster(seasonId: string, db: DbOrTx = getDb()): Promise<PublicFencer[]> {
  if (!isUuid(seasonId)) return [];
  const rows = await db
    .select({ id: rosterFencers.id, name: rosterFencers.name, year: rosterFencers.classYear, weapons: rosterFencers.weapons, team: rosterFencers.team })
    .from(rosterFencers)
    .innerJoin(rosterSeasons, eq(rosterSeasons.seasonId, rosterFencers.seasonId))
    .where(and(eq(rosterFencers.seasonId, seasonId), isNotNull(rosterSeasons.publishedAt)));
  return rows.map((r) => ({ ...r, weapons: r.weapons as Weapon[] })).sort(compareFencers);
}

/** Season names for ids (used by the results season menu). */
export async function getSeasonNames(ids: string[], db: DbOrTx = getDb()): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = await db.select({ id: seasons.id, name: seasons.name }).from(seasons).where(inArray(seasons.id, ids));
  return new Map(rows.map((r) => [r.id, r.name]));
}
