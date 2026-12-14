import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { runImport } from "@/server/services/transfer";
import { getEvent, listTrackEvents, saveEvent } from "@/server/services/events";
import { listDrills } from "@/server/services/library";
import { getCurriculum } from "@/server/services/curriculum";
import { restoreFromTrash } from "@/server/services/trash";
import { SEASON_ID, TRACK_A, makeUser, resetDb } from "./helpers";

// "Today" is Tue, Nov 10, 2026 for every test here.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterAll(() => vi.useRealTimers());
beforeEach(resetDb);

const F = (events: unknown[], extra: Record<string, unknown> = {}) => ({ format: "gl-fencing-plan", version: 1, events, ...extra });
const byKey = async () => new Map((await listTrackEvents(TRACK_A)).map((e) => [e.externalRef, e]));
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function seed() {
  const coach = await makeUser();
  const r = await runImport(
    coach,
    F([
      { key: "p-1105", date: "2026-11-05", theme: "Original past" },
      { key: "p-1112", date: "2026-11-12", theme: "Original" },
      { key: "p-1114", date: "2026-11-14", theme: "Not in the new plan" },
      { key: "m-1113", kind: "meet", date: "2026-11-13", title: "Dual meet" },
    ]),
    { dryRun: false, trackId: TRACK_A, scope: "all" },
  );
  expect(r.ok).toBe(true);
  return coach;
}

describe("import scope: the past stays as it happened", () => {
  it("by default skips past-dated events and never changes past practices", async () => {
    const coach = await seed();
    const r = await runImport(
      coach,
      F([
        { key: "p-1101", date: "2026-11-01", theme: "New but past" },
        { key: "p-1105", date: "2026-11-05", theme: "Rewritten past" },
        { key: "p-1112", date: "2026-11-12", theme: "Updated future" },
      ]),
      { dryRun: false, trackId: TRACK_A },
    );
    expect(r.ok).toBe(true);
    expect(r.scope).toBe("future");
    expect(r.today).toBe("2026-11-10");
    expect(r.skippedPast).toBe(2); // both past-dated file events
    const rows = await byKey();
    expect(rows.get("p-1105")!.theme).toBe("Original past");
    expect(rows.get("p-1112")!.theme).toBe("Updated future");
    expect(rows.has("p-1101")).toBe(false);
    expect(r.removed).toEqual([]); // not a replace import
  });

  it("a future event whose key belongs to a past or already-logged practice is left alone", async () => {
    const coach = await seed();
    const today = (await runImport(coach, F([{ key: "p-today", date: "2026-11-10", theme: "Today", blocks: [{ lane: "shared", title: "Warm-up", duration: 20 }] }]), { dryRun: false, trackId: TRACK_A })).ok;
    expect(today).toBe(true);
    const row = (await byKey()).get("p-today")!;
    await saveEvent(coach, row.id, { baseVersion: row.version, doc: { ...row, blocks: row.blocks.map((b) => ({ ...b, done: true })) } });
    const r = await runImport(coach, F([{ key: "p-1105", date: "2026-11-20", theme: "Moved into the future" }, { key: "p-today", date: "2026-11-10", theme: "Rewritten" }]), { dryRun: false, trackId: TRACK_A });
    expect(r.keptPast).toHaveLength(2);
    const rows = await byKey();
    expect(rows.get("p-1105")!.date).toBe("2026-11-05");
    expect(rows.get("p-today")!.theme).toBe("Today");
  });

  it("including past dates (an explicit choice) changes the past too", async () => {
    const coach = await seed();
    const r = await runImport(coach, F([{ key: "p-1105", date: "2026-11-05", theme: "Rewritten past" }]), { dryRun: false, trackId: TRACK_A, scope: "all" });
    expect(r.ok).toBe(true);
    expect((await byKey()).get("p-1105")!.theme).toBe("Rewritten past");
  });
});

describe("replace imports", () => {
  it("moves this track's future events of the file's kinds that are not in the file to ONE restorable Trash batch", async () => {
    const coach = await seed();
    const file = F([
      { key: "p-1112", date: "2026-11-12", theme: "New plan" },
      { key: "p-1116", date: "2026-11-16", theme: "New plan" },
    ]);
    const dry = await runImport(coach, file, { dryRun: true, trackId: TRACK_A, replace: true });
    expect(dry.ok).toBe(true);
    expect(dry.removed.map((x) => x.date)).toEqual(["2026-11-14"]);
    expect((await byKey()).has("p-1114")).toBe(true); // dry run changed nothing

    const r = await runImport(coach, file, { dryRun: false, trackId: TRACK_A, replace: true });
    expect(r.removed.map((x) => x.date)).toEqual(["2026-11-14"]);
    expect(r.removedBatchId).toBeTruthy();
    const rows = await byKey();
    expect(rows.has("p-1114")).toBe(false); // in Trash
    expect(rows.get("m-1113")!.kind).toBe("meet"); // other kinds kept
    expect(rows.get("p-1105")!.theme).toBe("Original past"); // past kept
    expect(rows.get("p-1116")!.theme).toBe("New plan");

    // the whole batch comes back in one step
    await restoreFromTrash(coach, { seasonId: SEASON_ID, batchId: r.removedBatchId });
    expect((await byKey()).get("p-1114")!.theme).toBe("Not in the new plan");
  });

  it("re-importing the same plan with replace is a no-op", async () => {
    const coach = await seed();
    const file = F([{ key: "p-1112", date: "2026-11-12", theme: "Original" }, { key: "p-1114", date: "2026-11-14", theme: "Not in the new plan" }]);
    const r = await runImport(coach, file, { dryRun: false, trackId: TRACK_A, replace: true });
    expect(r.removed).toEqual([]);
    expect(r.counts.events).toMatchObject({ created: 0, updated: 0, unchanged: 2 });
  });

  it("with past dates included, past events not in the file are replaced too", async () => {
    const coach = await seed();
    const r = await runImport(coach, F([{ key: "p-1112", date: "2026-11-12" }, { key: "p-1114", date: "2026-11-14" }]), { dryRun: false, trackId: TRACK_A, replace: true, scope: "all" });
    expect(r.removed.map((x) => x.date)).toEqual(["2026-11-05"]);
  });

  it("an import with errors removes nothing", async () => {
    const coach = await seed();
    const r = await runImport(coach, F([{ key: "dup", date: "2026-11-20" }, { key: "dup", date: "2026-11-21" }]), { dryRun: false, trackId: TRACK_A, replace: true });
    expect(r.ok).toBe(false);
    expect((await byKey()).has("p-1114")).toBe(true);
  });
});

describe("themes, drill mapping and pictures in imports", () => {
  it("creates and updates themes, and maps drills and blocks to theme › category by name", async () => {
    const coach = await makeUser();
    const before = await getCurriculum();
    const someFoil = before.themes.find((t) => t.weapon === "foil")!;
    const r = await runImport(
      coach,
      F(
        [
          {
            key: "s-1",
            date: "2026-11-12",
            blocks: [
              { lane: "saber", title: "Feint 4, disengage, finish 3", duration: 20, sets: 3, reps: 5, curriculum: "Second intention / Feint-parry-riposte" },
              { lane: "foil", drill: "beat-lunge", duration: 15 },
              { lane: "epee", title: "Mystery drill", duration: 10, curriculum: { theme: "No such theme" } },
            ],
          },
        ],
        {
          themes: [
            { weapon: "saber", name: "Second intention", color: "#7c3aed", categories: [{ name: "Feint-parry-riposte" }] },
            { weapon: "foil", name: someFoil.name, color: "#0f766e" },
          ],
          drills: [{ key: "beat-lunge", title: "Beat and lunge", weapons: ["foil"], summary: "Beat 4, extend, lunge", diagram: "o-->  <--o", curriculum: someFoil.name }],
        },
      ),
      { dryRun: false, trackId: TRACK_A },
    );
    expect(r.ok).toBe(true);
    expect(r.counts.themes).toMatchObject({ created: 1, updated: 1 });
    expect(r.curriculumChanges.some((l) => l.includes("Second intention"))).toBe(true);
    expect(r.warnings.some((w) => w.includes("No such theme"))).toBe(true);

    const after = await getCurriculum();
    const second = after.themes.find((t) => t.name === "Second intention")!;
    expect(after.themes.find((t) => t.id === someFoil.id)!.color).toBe("#0f766e");
    const ev = (await byKey()).get("s-1")!;
    const [saber, foil, epee] = ev.blocks;
    expect(saber.themeId).toBe(second.id);
    expect(saber.categoryId).toBe(second.categories[0].id);
    expect(saber.sets).toBe("3");
    expect(foil.themeId).toBe(someFoil.id); // from the drill
    expect(foil.summary).toBe("Beat 4, extend, lunge");
    expect(foil.diagram).toBe("o-->  <--o");
    expect(epee.themeId).toBeNull();
    const drill = (await listDrills({ trackId: TRACK_A })).find((d) => d.externalRef === "beat-lunge")!;
    expect(drill.details.themeId).toBe(someFoil.id);
  });

  it("links pictures by explicit file name or by drill key/title, and a dry run stores none", async () => {
    const coach = await makeUser();
    const file = F([{ key: "e-1", date: "2026-11-12", blocks: [{ lane: "foil", drill: "beat-lunge", duration: 15 }, { lane: "epee", title: "Flick", duration: 10, image: "flick-diagram.png" }, { lane: "saber", title: "Other", duration: 10, image: "missing.png" }] }], {
      drills: [{ key: "beat-lunge", title: "Beat and lunge", weapons: ["foil"] }],
    });
    const imageFiles = [
      { name: "beat-lunge.png", data: PNG },
      { name: "flick-diagram.png", data: Buffer.concat([PNG, Buffer.from([0])]) },
    ];
    const dry = await runImport(coach, file, { dryRun: true, trackId: TRACK_A, imageFiles });
    expect(dry.images.linked).toBe(2);
    expect(dry.images.missing).toEqual(["missing.png"]);
    const count = async () => Number((await getDb().execute(sql`SELECT count(*)::int AS n FROM media`)).rows[0].n);
    expect(await count()).toBe(0);

    const r = await runImport(coach, file, { dryRun: false, trackId: TRACK_A, imageFiles });
    expect(r.ok).toBe(true);
    expect(await count()).toBe(2);
    const ev = (await byKey()).get("e-1")!;
    expect(ev.blocks[0].imageId).toBeTruthy();
    expect(ev.blocks[1].imageId).toBeTruthy();
    expect(ev.blocks[0].imageId).not.toBe(ev.blocks[1].imageId);
    expect(ev.blocks[2].imageId).toBeNull();
    const again = await getEvent(ev.id);
    expect(again!.blocks[0].imageId).toBe(ev.blocks[0].imageId);
  });
});
