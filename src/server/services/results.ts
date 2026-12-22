import "server-only";
import { and, desc, eq, inArray, lte } from "drizzle-orm";
import { getDb, type DbOrTx, type Tx } from "@/server/db";
import { eventResults, logicalEvents, publicEvents, users } from "@/server/db/schema";
import { ConflictError, badRequest, notFound } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import { audit } from "@/server/audit";
import { TEAMS, resultInputSchema, teamsOf, type Team, type TeamResult } from "@/lib/hub/results";
import { COMPETITION_KINDS } from "@/lib/constants";
import { publicTitle } from "@/lib/meets";
import { isUuid } from "./ids";

export interface CoachResult extends TeamResult {
  version: number;
  updatedAt: string;
  updatedByName: string | null;
}

export interface CoachResultEvent {
  id: string;
  date: string;
  kind: string;
  title: string;
  opponent: string;
  homeAway: string | null;
  /** The GL teams this event is for. */
  teams: Team[];
  results: CoachResult[];
}

async function toCoach(rows: Array<typeof eventResults.$inferSelect>, db: DbOrTx): Promise<Array<{ logicalId: string; result: CoachResult }>> {
  const names = new Map((await db.select({ id: users.id, name: users.name }).from(users)).map((u) => [u.id, u.name]));
  return rows.map((r) => ({
    logicalId: r.logicalId,
    result: {
      team: r.team,
      glScore: r.glScore,
      oppScore: r.oppScore,
      saber: r.saber,
      foil: r.foil,
      epee: r.epee,
      place: r.place,
      fieldSize: r.fieldSize,
      note: r.note,
      links: r.links,
      version: r.version,
      updatedAt: new Date(r.updatedAt).toISOString(),
      updatedByName: r.updatedBy ? (names.get(r.updatedBy) ?? null) : null,
    },
  }));
}

/** Published meets and tournaments that have started (`time` = the clock time now), newest first, with their results. */
export async function listResultEvents(today: string, time: string, db: DbOrTx = getDb()): Promise<CoachResultEvent[]> {
  const rows = await db
    .select({ payload: publicEvents.payload })
    .from(publicEvents)
    .where(and(lte(publicEvents.date, today), inArray(publicEvents.kind, [...COMPETITION_KINDS])))
    .orderBy(desc(publicEvents.date), desc(publicEvents.startTime))
    .limit(300);
  const list = rows.map((r) => r.payload).filter((e) => e.status !== "canceled" && (e.date < today || (e.startTime ?? "00:00") <= time));
  const saved = list.length ? await toCoach(await db.select().from(eventResults).where(inArray(eventResults.logicalId, list.map((e) => e.id))), db) : [];
  return list.map((e) => {
    const results = TEAMS.flatMap((t) => saved.filter((r) => r.logicalId === e.id && r.result.team === t).map((r) => r.result));
    const teams = teamsOf(e.meet?.teams);
    return {
      id: e.id,
      date: e.date,
      kind: e.kind,
      title: publicTitle(e),
      opponent: e.meet?.opponent ?? "",
      homeAway: e.meet?.homeAway ?? null,
      teams: TEAMS.filter((t) => teams.includes(t) || results.some((r) => r.team === t)),
      results,
    };
  });
}

function readTeam(v: string): Team {
  if (!TEAMS.includes(v as Team)) throw notFound("Unknown team.");
  return v as Team;
}

async function lockResult(tx: Tx, id: string, team: Team) {
  if (!isUuid(id)) throw notFound("Event not found.");
  // Lock the event's identity so two first saves can't both insert.
  const [ev] = await tx.select({ id: logicalEvents.id }).from(logicalEvents).where(eq(logicalEvents.id, id)).for("update").limit(1);
  if (!ev) throw notFound("Event not found.");
  const [cur] = await tx.select().from(eventResults).where(and(eq(eventResults.logicalId, id), eq(eventResults.team, team))).limit(1);
  return cur ?? null;
}

/** Saves one team's result. `baseVersion` 0 = there was no result when the form was opened. */
export async function saveResult(actor: SessionUser, id: string, teamInput: string, body: { baseVersion?: unknown; result?: unknown }): Promise<CoachResult> {
  const team = readTeam(teamInput);
  const d = resultInputSchema.parse(body.result);
  return getDb().transaction(async (tx) => {
    const cur = await lockResult(tx, id, team);
    if ((cur?.version ?? 0) !== body.baseVersion) throw new ConflictError({ result: cur ? (await toCoach([cur], tx))[0].result : null }, "Another coach saved this result since you opened it.");
    const [ev] = await tx.select({ kind: publicEvents.kind }).from(publicEvents).where(eq(publicEvents.logicalId, id)).limit(1);
    if (!ev && !cur) throw badRequest("Publish this event before entering a result.");
    if (ev && !(COMPETITION_KINDS as readonly string[]).includes(ev.kind)) throw badRequest("Results are for meets and tournaments.");
    const [row] = cur
      ? await tx.update(eventResults).set({ ...d, version: cur.version + 1, updatedBy: actor.id, updatedAt: new Date().toISOString() }).where(and(eq(eventResults.logicalId, id), eq(eventResults.team, team))).returning()
      : await tx.insert(eventResults).values({ logicalId: id, team, ...d, updatedBy: actor.id }).returning();
    await audit(tx, actor.id, "result.saved", { eventId: id, team });
    return (await toCoach([row], tx))[0].result;
  });
}

/** Removes a result that was entered for the wrong meet or team. */
export async function deleteResult(actor: SessionUser, id: string, teamInput: string, baseVersion: unknown): Promise<void> {
  const team = readTeam(teamInput);
  await getDb().transaction(async (tx) => {
    const cur = await lockResult(tx, id, team);
    if (!cur) throw notFound("There is no result to remove.");
    if (cur.version !== baseVersion) throw new ConflictError({ result: (await toCoach([cur], tx))[0].result }, "Another coach saved this result since you opened it.");
    await tx.delete(eventResults).where(and(eq(eventResults.logicalId, id), eq(eventResults.team, team)));
    await audit(tx, actor.id, "result.removed", { eventId: id, team });
  });
}
