/**
 * Official competition schedule sync (Feature 1) against saved copies of the
 * athletic department's pages — no network.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { competitionSyncItems, events } from "@/server/db/schema";
import { createEvent, getEvent, listTrackEvents, saveEvent } from "@/server/services/events";
import { publish } from "@/server/services/publishing";
import { competitionStatus, runCompetitionSync, setCompetitionFetcherForTests } from "@/server/services/competitions";
import { getPublicEvent, getPublicEvents } from "@/server/services/public";
import { createTrack } from "@/server/services/tracks";
import { GL_ID, SEASON_ID, TRACK_A, makeUser, practiceDoc, resetDb } from "./helpers";

const dir = path.resolve("tests/fixtures/digitalsports");
let pages: Record<string, string> = {};

function useFixtures(overrides: Record<string, (html: string) => string> = {}) {
  pages = {};
  for (const f of fs.readdirSync(dir)) pages[f] = fs.readFileSync(path.join(dir, f), "utf8");
  for (const [f, fn] of Object.entries(overrides)) pages[f] = fn(pages[f]);
  setCompetitionFetcherForTests(async (url) => {
    if (url.includes("schedule_ajax.php")) return pages["team-schedule.html"];
    const eid = url.match(/eid=(\d+)/)?.[1];
    const page = eid ? pages[`details-${eid}.html`] : undefined;
    if (!page) throw new Error("not in fixtures");
    return page;
  });
}

beforeEach(async () => {
  await resetDb();
  useFixtures();
});
afterEach(() => setCompetitionFetcherForTests(null));

describe("official schedule sync", () => {
  it("links an existing meet, applies the official bus time to every track and the public page, and adds the rest", async () => {
    const coach = await makeUser();
    // The coach's own (imported) Montclair meet, published, with an older bus time.
    const montclair = await createEvent(
      coach,
      {
        kind: "meet",
        date: "2026-12-15",
        startTime: "18:30",
        title: "AT MONTCLAIR — VARSITY DUAL",
        locationNote: "George Ennis Annex - Montclair High School",
        meet: { opponent: "Montclair High School", homeAway: "away", busDepart: "17:15", reportTime: "16:45", busReturn: null, address: "", details: "Bring both team bags." },
      },
      { trackId: TRACK_A },
    );
    const practice = await createEvent(coach, practiceDoc({ date: "2026-12-14" }), { trackId: TRACK_A });
    await publish(coach, { trackId: TRACK_A, mode: "selected", rowIds: [montclair.id, practice.id] });
    const { trackId: B } = await createTrack(coach, { seasonId: SEASON_ID, name: "Track B", mode: "duplicate", sourceTrackId: TRACK_A });

    const r = await runCompetitionSync(coach, { trigger: "manual" });
    expect(r.status).toBe("ok");
    const s = r.summary!;
    expect(s.found).toBe(17);
    const linked = s.items.find((i) => i.externalId === "ds:7730291")!;
    expect(linked.action).toBe("linked");
    expect(linked.logicalId).toBe(montclair.logicalId);
    expect(linked.changes).toEqual(expect.arrayContaining([{ field: "busDepart", before: "17:15", after: "16:15" }]));
    expect(s.counts.new).toBe(16);

    // working copies in both tracks: official fields updated, coach fields kept
    const a = (await getEvent(montclair.id))!;
    expect(a.meet).toMatchObject({ busDepart: "16:15", reportTime: "16:45", details: "Bring both team bags.", address: "100 Chestnut St, Montclair, NJ 07042", officialNotes: "George Ennis Annex address: 141 Park St, Montclair" });
    expect(a.title).toBe("AT MONTCLAIR — VARSITY DUAL");
    expect(a.publication).toBe("published");
    const b = (await listTrackEvents(B)).find((e) => e.logicalId === montclair.logicalId)!;
    expect(b.meet?.busDepart).toBe("16:15");

    // students see the new bus time with a notice, same link
    const pub = (await getPublicEvent(montclair.logicalId))!;
    expect(pub.meet?.busDepart).toBe("16:15");
    expect(pub.meet?.officialUrl).toContain("eid=7730291");
    expect(pub.notice?.text).toMatch(/bus departs 4:15 PM/);

    // new competitions exist in both tracks and are published (auto-publish on)
    const cetrulo = s.items.find((i) => i.externalId === "ds:7824349")!;
    expect(cetrulo.action).toBe("new");
    const cet = (await getPublicEvent(cetrulo.logicalId!))!;
    expect(cet).toMatchObject({ kind: "tournament", title: "Cetrulo Tournament (Boys)", date: "2027-01-16", startTime: "08:00", meet: expect.objectContaining({ busDepart: "06:40", teams: "boys" }) });
    expect((await listTrackEvents(B)).some((e) => e.logicalId === cetrulo.logicalId)).toBe(true);
    const home = s.items.find((i) => i.externalId === "ds:7754266")!;
    const homeEv = (await getPublicEvent(home.logicalId!))!;
    expect(homeEv.location?.name).toBe("Governor Livingston High School – Red Gym"); // matched the shared location
    expect(homeEv.meet?.homeAway).toBe("home");
    // the practice was not touched
    expect((await getEvent(practice.id))!.publication).toBe("published");

    // a second run changes nothing and creates no duplicates
    const again = await runCompetitionSync(coach, { trigger: "manual" });
    expect(again.summary!.counts).toMatchObject({ new: 0, updated: 0, linked: 0, unchanged: 17 });
    expect((await getPublicEvents("2026-12-01", "2027-03-31")).filter((e) => e.kind === "meet" || e.kind === "tournament")).toHaveLength(17);
  });

  it("applies only fields that changed officially, keeps a coach's own edit otherwise, and reports drops", async () => {
    const coach = await makeUser();
    await runCompetitionSync(coach, { trigger: "manual" });
    const mka = (await getDb().select().from(competitionSyncItems).where(eq(competitionSyncItems.externalId, "ds:7769723")))[0];
    const row = (await listTrackEvents(TRACK_A)).find((e) => e.logicalId === mka.logicalId)!;
    // coach changes the bus time by hand (e.g. a phone call) — the sync must not undo it while the official value is unchanged
    await saveEvent(coach, row.id, { baseVersion: row.version, doc: { ...row, meet: { ...row.meet!, busDepart: "14:50" } } });
    expect((await runCompetitionSync(coach, { trigger: "manual" })).summary!.counts.updated).toBe(0);
    expect((await getEvent(row.id))!.meet?.busDepart).toBe("14:50");

    // the athletic department moves the bus to 2:45 PM and the start to 4:15 PM → applied
    useFixtures({ "details-7769723.html": (h) => h.replace("Departure Time: 3:00 PM", "Departure Time: 2:45 PM").replace("4:30&nbsp;PM EST", "4:15&nbsp;PM EST") });
    const r = await runCompetitionSync(coach, { trigger: "manual" });
    const item = r.summary!.items.find((i) => i.externalId === "ds:7769723")!;
    expect(item.action).toBe("updated");
    expect(item.changes.map((c) => c.field).sort()).toEqual(["busDepart", "startTime"]);
    expect((await getEvent(row.id))!.meet?.busDepart).toBe("14:45");
    expect((await getPublicEvent(mka.logicalId!))!).toMatchObject({ startTime: "16:15", meet: expect.objectContaining({ busDepart: "14:45" }) });

    // a competition removed from the official schedule is reported, never deleted
    useFixtures({ "team-schedule.html": (h) => h.replace(/eid=7613827/g, "eid=0000000") });
    const dropped = await runCompetitionSync(coach, { trigger: "manual" });
    const missing = dropped.summary!.items.find((i) => i.externalId === "ds:7613827")!;
    expect(missing.action).toBe("missing");
    expect(await getPublicEvent(missing.logicalId!)).not.toBeNull();
  });

  it("previews without changing anything, and rate-limits automatic runs", async () => {
    const coach = await makeUser();
    const preview = await runCompetitionSync(coach, { trigger: "manual", dryRun: true });
    expect(preview.status).toBe("preview");
    expect(preview.summary!.applied).toBe(false);
    expect(preview.summary!.counts.new).toBe(17);
    expect(await getDb().select().from(events)).toHaveLength(0);
    expect(await getPublicEvents("2026-12-01", "2027-03-31")).toHaveLength(0);

    const auto1 = await runCompetitionSync(null, { trigger: "auto" });
    expect(auto1.status).toBe("ok");
    const auto2 = await runCompetitionSync(null, { trigger: "cron" });
    expect(auto2.status).toBe("skipped"); // ran less than ~20 hours ago
    const st = await competitionStatus();
    expect(st.lastSuccess).not.toBeNull();
    expect(st.items.length).toBe(17);
    void GL_ID;
  });
});
