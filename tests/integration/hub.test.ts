/** Team Hub services: what reaches the public, what never does, and what survives. */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { auditLog, eventResults } from "@/server/db/schema";
import { ConflictError } from "@/server/errors";
import { createEvent, findVariant, listTrackEvents, saveEvent } from "@/server/services/events";
import { publish } from "@/server/services/publishing";
import { createTrack } from "@/server/services/tracks";
import { createPost, deleteDraft, listPosts, updatePost } from "@/server/services/posts";
import { createSection, deleteSection, listSections, reorderSections, updateSection } from "@/server/services/pages";
import { addFencer, getRoster, importRoster, setRosterPublished, updateFencer } from "@/server/services/roster";
import { deleteResult, listResultEvents, saveResult } from "@/server/services/results";
import { getEventResults, getPublicPost, getPublicPosts, getPublicResults, getPublicRoster, getPublicSection, getPublicSections, getPublishedRosterSeasons, getUrgentPosts } from "@/server/services/publicHub";
import { getPublicEvents } from "@/server/services/public";
import type { SessionUser } from "@/server/auth/sessions";
import { SEASON_ID, TRACK_A, makeUser, practiceDoc, resetDb } from "./helpers";

beforeEach(resetDb);

const TZ = "America/New_York";
const POST = { title: "Potluck", message: "Bring a dish.", from: "parents" };
const NOTE = "PRIVATE-NOTE-7f3a";

function meetDoc(date: string, title = "At Example High School") {
  return { ...practiceDoc({ date, title }), kind: "meet", theme: "", blocks: [], meet: { opponent: "Example High School", homeAway: "away", teams: "both", reportTime: "16:15", busDepart: "16:30", busReturn: "21:15" } };
}
async function publishedMeet(coach: SessionUser, date = "2026-11-20") {
  const ev = await createEvent(coach, meetDoc(date), { trackId: TRACK_A });
  await publish(coach, { trackId: TRACK_A, mode: "selected", rowIds: [ev.id] });
  return ev;
}

describe("posts", () => {
  it("shows published posts only, and hiding takes a post off at once", async () => {
    const coach = await makeUser();
    const draft = await createPost(coach, POST);
    expect(await getPublicPosts(TZ)).toEqual([]);
    expect(await getPublicPost(draft.id, TZ)).toBeNull();
    const live = await updatePost(coach, draft.id, { baseVersion: draft.version, status: "published" });
    const pub = (await getPublicPost(draft.id, TZ))!;
    expect(pub).toMatchObject({ title: "Potluck", from: "parents", updatedAt: null });
    // Families see the group, never the coach who posted.
    expect(JSON.stringify(pub)).not.toContain(coach.name);
    expect(live.publishedByName).toBe(coach.name);
    const hidden = await updatePost(coach, draft.id, { baseVersion: live.version, status: "hidden" });
    expect(await getPublicPosts(TZ)).toEqual([]);
    expect(await getPublicPost(draft.id, TZ)).toBeNull();
    await updatePost(coach, draft.id, { baseVersion: hidden.version, status: "published" });
    expect(await getPublicPosts(TZ)).toHaveLength(1);
  });

  it("marks an edited published post as updated, but not an edited draft or an unchanged save", async () => {
    const coach = await makeUser();
    const d = await createPost(coach, POST);
    const d2 = await updatePost(coach, d.id, { baseVersion: d.version, post: { ...POST, title: "Potluck!" } });
    const p = await updatePost(coach, d.id, { baseVersion: d2.version, status: "published" });
    const same = await updatePost(coach, d.id, { baseVersion: p.version, post: { ...POST, title: "Potluck!" } });
    expect((await getPublicPost(d.id, TZ))!.updatedAt).toBeNull();
    await updatePost(coach, d.id, { baseVersion: same.version, post: { ...POST, title: "Potluck moved" } });
    expect((await getPublicPost(d.id, TZ))!.updatedAt).not.toBeNull();
  });

  it("refuses a save based on an old version and deleting a published post", async () => {
    const coach = await makeUser();
    const p = await createPost(coach, POST, "published");
    await updatePost(coach, p.id, { baseVersion: 1, post: { ...POST, title: "First" } });
    await expect(updatePost(coach, p.id, { baseVersion: 1, post: { ...POST, title: "Second" } })).rejects.toBeInstanceOf(ConflictError);
    expect((await listPosts())[0].title).toBe("First");
    await expect(deleteDraft(coach, p.id, 2)).rejects.toMatchObject({ code: "published" });
  });

  it("turns the urgent banner off at its end time and never shows one for a hidden post", async () => {
    const coach = await makeUser();
    const p = await createPost(coach, { ...POST, urgentUntil: { date: "2027-01-10", time: "17:00" } }, "published");
    expect(await getUrgentPosts(new Date("2027-01-10T21:59:00Z"))).toHaveLength(1);
    expect(await getUrgentPosts(new Date("2027-01-10T22:00:00Z"))).toEqual([]);
    await updatePost(coach, p.id, { baseVersion: p.version, status: "hidden" });
    expect(await getUrgentPosts(new Date("2027-01-10T21:59:00Z"))).toEqual([]);
  });

  it("links to an event and doesn't reveal one that isn't published", async () => {
    const coach = await makeUser();
    const ev = await createEvent(coach, meetDoc("2026-11-20", "SECRET SCRIMMAGE"), { trackId: TRACK_A });
    const p = await createPost(coach, { ...POST, eventId: ev.logicalId }, "published");
    expect((await getPublicPost(p.id, TZ))!.event).toBeNull();
    await publish(coach, { trackId: TRACK_A, mode: "selected", rowIds: [ev.id] });
    expect((await getPublicPosts(TZ, { eventId: ev.logicalId })).map((x) => x.event?.title)).toEqual(["Secret Scrimmage"]);
  });
});

describe("results", () => {
  const score = { glScore: 18, oppScore: 9, saber: 6, foil: 5, epee: 7 };
  it("stay attached when the event is republished from another planning track", async () => {
    const coach = await makeUser();
    const ev = await publishedMeet(coach);
    await saveResult(coach, ev.logicalId, "girls", { baseVersion: 0, result: score });
    const { trackId: B } = await createTrack(coach, { seasonId: SEASON_ID, name: "Track B", mode: "duplicate", sourceTrackId: TRACK_A });
    const rowB = (await findVariant(ev.logicalId, B))!;
    const cur = (await listTrackEvents(B)).find((r) => r.id === rowB)!;
    await saveEvent(coach, rowB, { baseVersion: cur.version, doc: meetDoc("2026-11-21", "At Example (moved)") });
    await publish(coach, { trackId: B, mode: "selected", rowIds: [rowB] });
    const [pub] = await getPublicResults();
    expect(pub).toMatchObject({ id: ev.logicalId, date: "2026-11-21", title: "At Example (moved)", results: [{ team: "girls", ...score }] });
  });

  it("checks versions, keeps teams apart and lists only meets that have started", async () => {
    const coach = await makeUser();
    const ev = await publishedMeet(coach);
    expect(await listResultEvents("2026-11-20", "15:00")).toEqual([]);
    expect(await listResultEvents("2026-11-20", "16:00")).toHaveLength(1);
    const first = await saveResult(coach, ev.logicalId, "boys", { baseVersion: 0, result: score });
    await expect(saveResult(coach, ev.logicalId, "boys", { baseVersion: 0, result: score })).rejects.toBeInstanceOf(ConflictError);
    expect(await getEventResults(ev.logicalId)).toHaveLength(1);
    await deleteResult(coach, ev.logicalId, "boys", first.version);
    expect(await getEventResults(ev.logicalId)).toEqual([]);
  });

  it("starter results are added only where the event exists and never overwrite one", async () => {
    const coach = await makeUser();
    const stmt = fs.readFileSync(path.resolve("drizzle/0005_team_hub_content.sql"), "utf8").split("--> statement-breakpoint").find((s) => s.includes('INSERT INTO "event_results"'))!;
    await getDb().execute(sql.raw(stmt));
    expect(await getDb().select().from(eventResults)).toEqual([]);
    const id = "58d40830-8e5a-46df-88eb-91a3edd442b8";
    await getDb().execute(sql`INSERT INTO logical_events (id, season_id) VALUES (${id}, ${SEASON_ID})`);
    await getDb().execute(sql`INSERT INTO event_results (logical_id, team, gl_score, opp_score) VALUES (${id}, 'girls', 1, 26)`);
    await getDb().execute(sql.raw(stmt));
    await getDb().execute(sql.raw(stmt));
    const rows = await getDb().select().from(eventResults);
    expect(rows.map((r) => [r.team, r.glScore]).sort()).toEqual([["boys", 21], ["girls", 1]]);
    expect(coach.id).toBeTruthy();
  });
});

describe("roster", () => {
  const LIST = "name,year,weapon,team,phone\nTest Fencer One,Sr,epee,girls,555\nTest Fencer Two,,foil/sabre,boys,555";
  it("is private until published, and publishing can be undone", async () => {
    const coach = await makeUser();
    const { plan, saved } = await importRoster(coach, { seasonId: SEASON_ID, text: LIST, mode: "merge" });
    expect(saved).toBe(false);
    expect((await getRoster(SEASON_ID)).fencers).toEqual([]);
    await importRoster(coach, { seasonId: SEASON_ID, text: LIST, mode: "merge", dryRun: false, baseVersion: plan.baseVersion });
    expect(await getPublishedRosterSeasons()).toEqual([]);
    expect(await getPublicRoster(SEASON_ID)).toEqual([]);
    const r = await getRoster(SEASON_ID);
    const live = await setRosterPublished(coach, { seasonId: SEASON_ID, published: true, baseVersion: r.version });
    const pub = await getPublicRoster(SEASON_ID);
    expect(pub.map((f) => Object.keys(f).sort())).toEqual([["id", "name", "team", "weapons", "year"], ["id", "name", "team", "weapons", "year"]]);
    await setRosterPublished(coach, { seasonId: SEASON_ID, published: false, baseVersion: live.version });
    expect(await getPublicRoster(SEASON_ID)).toEqual([]);
  });

  it("replaces or merges, keeps a known year, and refuses a stale preview", async () => {
    const coach = await makeUser();
    const one = await addFencer(coach, SEASON_ID, { name: "Test Fencer One", year: "junior", weapons: ["foil"], team: "girls" });
    await addFencer(coach, SEASON_ID, { name: "Test Fencer Nine", year: null, weapons: ["saber"], team: "boys" });
    await expect(addFencer(coach, SEASON_ID, { name: "test  fencer ONE", year: null, weapons: ["foil"], team: "girls" })).rejects.toMatchObject({ code: "duplicate_name" });
    const text = "name,year,weapon,team\nTest Fencer One,,épée,girls";
    const { plan } = await importRoster(coach, { seasonId: SEASON_ID, text, mode: "replace" });
    expect(plan.counts).toMatchObject({ update: 1, remove: 1 });
    await updateFencer(coach, one.id, { baseVersion: one.version, fencer: { name: "Test Fencer One", year: "senior", weapons: ["foil"], team: "girls" } });
    await expect(importRoster(coach, { seasonId: SEASON_ID, text, mode: "replace", dryRun: false, baseVersion: plan.baseVersion })).rejects.toBeInstanceOf(ConflictError);
    const again = await importRoster(coach, { seasonId: SEASON_ID, text, mode: "replace" });
    await importRoster(coach, { seasonId: SEASON_ID, text, mode: "replace", dryRun: false, baseVersion: again.plan.baseVersion });
    expect((await getRoster(SEASON_ID)).fencers.map((f) => [f.name, f.year, f.weapons])).toEqual([["Test Fencer One", "senior", ["epee"]]]);
  });

  it("never writes names to the activity log, public events or error messages", async () => {
    const coach = await makeUser();
    const { plan } = await importRoster(coach, { seasonId: SEASON_ID, text: LIST, mode: "merge" });
    await importRoster(coach, { seasonId: SEASON_ID, text: LIST, mode: "merge", dryRun: false, baseVersion: plan.baseVersion });
    const log = JSON.stringify(await getDb().select().from(auditLog));
    expect(log).toContain("roster.imported");
    expect(log).not.toContain("Test Fencer");
    await publishedMeet(coach);
    expect(JSON.stringify(await getPublicEvents("2026-08-01", "2027-07-31"))).not.toContain("Test Fencer");
    // Database errors quote their parameters; the roster service must not pass them on.
    await getDb().execute(sql`ALTER TABLE roster_fencers ADD CONSTRAINT tmp_fail CHECK (name <> 'Test Fencer Ten')`);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const err = await addFencer(coach, SEASON_ID, { name: "Test Fencer Ten", year: null, weapons: ["foil"], team: "girls" }).catch((e: unknown) => e as Error);
      expect(err).toBeInstanceOf(Error);
      const e = err as Error;
      expect(`${e.message} ${e.stack} ${JSON.stringify(e.cause ?? "")}`).not.toContain("Fencer Ten");
      expect(JSON.stringify(spy.mock.calls)).not.toContain("Fencer Ten");
    } finally {
      spy.mockRestore();
      await getDb().execute(sql`ALTER TABLE roster_fencers DROP CONSTRAINT tmp_fail`);
    }
  });
});

describe("page sections", () => {
  it("publishes only published sections and never the private note", async () => {
    const coach = await makeUser();
    const input = { title: "Bus rules", body: "Ride the bus.", coachNote: NOTE };
    const s = await createSection(coach, "guide", input);
    expect(await getPublicSections("guide")).toEqual([]);
    expect(await getPublicSection("guide", s.key)).toBeNull();
    const live = await updateSection(coach, s.id, { baseVersion: s.version, section: { ...input, published: true } });
    const pub = await getPublicSections("guide");
    expect(pub.map((x) => x.title)).toEqual(["Bus rules"]);
    expect(JSON.stringify(pub)).not.toContain(NOTE);
    expect(JSON.stringify(await getPublicSection("guide", s.key))).not.toContain(NOTE);
    await expect(deleteSection(coach, s.id, live.version)).rejects.toMatchObject({ code: "published" });
    await expect(updateSection(coach, s.id, { baseVersion: 1, section: input })).rejects.toBeInstanceOf(ConflictError);
  });
  it("reorders, and refuses an order based on an old list", async () => {
    const coach = await makeUser();
    const a = await createSection(coach, "life", { title: "A" });
    const b = await createSection(coach, "life", { title: "B" });
    await reorderSections(coach, "life", [b.id, a.id], [a.id, b.id]);
    expect((await listSections()).map((s) => s.title)).toEqual(["B", "A"]);
    await expect(reorderSections(coach, "life", [a.id, b.id], [a.id, b.id])).rejects.toBeInstanceOf(ConflictError);
  });
  it("starter content loads once and never overwrites a coach's edit", async () => {
    const seeds = fs.readFileSync(path.resolve("drizzle/0005_team_hub_content.sql"), "utf8").split("--> statement-breakpoint").filter((s) => s.includes('INSERT INTO "page_sections"'));
    for (const s of seeds) await getDb().execute(sql.raw(s));
    const all = await listSections();
    const count = (p: string, published: boolean) => all.filter((s) => s.page === p && s.published === published).length;
    expect([count("guide", true), count("guide", false), count("life", true), count("life", false), count("learn", true), count("learn", false)]).toEqual([6, 6, 1, 7, 11, 0]);
    const coach = await makeUser();
    const practice = all.find((s) => s.key === "practice")!;
    await updateSection(coach, practice.id, { baseVersion: practice.version, section: { title: "Practice", body: "New text", published: true } });
    for (const s of seeds) await getDb().execute(sql.raw(s));
    const after = await listSections();
    expect(after).toHaveLength(all.length);
    expect(after.find((s) => s.key === "practice")!.body).toBe("New text");
    // Nothing public carries a note.
    expect(all.filter((s) => s.published && s.coachNote)).toEqual([]);
  });
});
