/** Sets-and-reps practices end to end: suggestions, themes, the practice log, the demo and the starting pages. */
import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { findTheme, type Curriculum } from "@/lib/curriculum";
import { hasDetailed, toExercises } from "@/lib/exercises";
import { sectionInputSchema } from "@/lib/hub/pages";
import { logCsv } from "@/lib/practiceLog";
import { uniqueKnown } from "@/lib/suggest";
import type { SessionUser } from "@/server/auth/sessions";
import { createCategory, createTheme, getCurriculum, setCurriculumOrder, updateCategory, updateTheme } from "@/server/services/curriculum";
import { loadDemoData, removeDemoData } from "@/server/services/demo";
import { createEvent, getEvent, listTrackEvents } from "@/server/services/events";
import { createDrill } from "@/server/services/library";
import { createSection, listSections } from "@/server/services/pages";
import { getPublicEvent } from "@/server/services/public";
import { getPublicSections } from "@/server/services/publicHub";
import { publish, setCanceled } from "@/server/services/publishing";
import { knownExercises } from "@/server/services/suggestions";
import { SECRET, TRACK_A, exerciseDoc, makeUser, practiceDoc, resetDb, seedStatements } from "./helpers";

beforeEach(resetDb);

const idOf = (c: Curriculum, theme: string, sub?: string) => {
  const at = findTheme(c, theme, sub)!;
  return { themeId: at.theme.id, categoryId: at.category?.id ?? null };
};
const add = (coach: SessionUser, doc: unknown) => createEvent(coach, doc, { trackId: TRACK_A });
const publishAll = async (coach: SessionUser) => publish(coach, { trackId: TRACK_A, mode: "selected", rowIds: (await listTrackEvents(TRACK_A)).map((e) => e.id) });

describe("a practice in sets and reps", () => {
  it("reaches students with its theme, footnote and video, and without the coach's note", async () => {
    const coach = await makeUser();
    const c = await getCurriculum();
    const foot = idOf(c, "footwork-distance", "rhythm");
    const ev = await add(coach, exerciseDoc("2027-01-11", [["Partner mirror", foot.themeId, { categoryId: foot.categoryId, summary: "One leads.", sets: "3", reps: "2", repsNote: "1 rep = the width of the gym", links: [{ label: "", url: "youtu.be/kTw05gC2T9Y" }], privateNotes: SECRET }]]));
    await publishAll(coach);
    const live = (await getPublicEvent(ev.logicalId))!;
    expect(JSON.stringify(live)).not.toContain(SECRET);
    expect(toExercises(live.blocks, c)[0]).toMatchObject({ name: "Partner mirror", description: "One leads.", sets: "3", reps: "2", repsNote: "1 rep = the width of the gym", links: [{ url: "https://youtu.be/kTw05gC2T9Y" }], theme: { name: "Footwork and distance" }, category: { name: "Rhythm and tempo changes" } });
  });
});

describe("exercises offered while planning", () => {
  it("come from the closest practices, the library and the prevention page, never from canceled practices or the one being edited", async () => {
    const coach = await makeUser();
    const c = await getCurriculum();
    const blade = idOf(c, "blade-work").themeId;
    const near = await add(coach, exerciseDoc("2027-01-11", [["Parry 4", blade, { sets: "4" }]]));
    await add(coach, exerciseDoc("2027-01-04", [["Parry 4", blade, { sets: "3" }], ["Beat attack", blade]]));
    const editing = await add(coach, exerciseDoc("2027-01-12", [["Only here", blade]]));
    const off = await add(coach, exerciseDoc("2027-01-13", [["Canceled one", blade]]));
    await setCanceled(coach, off.id, { canceled: true, reason: "Snow", publish: false });
    await createDrill(coach, { title: "Coupé", category: "technical", details: { themeId: blade, sets: "2" } });
    await createSection(coach, "prevent", { title: "Quick set", published: true, exercises: [{ name: "Heel raise", sets: "1" }] });
    await createSection(coach, "prevent", { title: "Ankles and feet", published: true, exercises: [{ name: "Heel raise", sets: "2", video: "youtu.be/kTw05gC2T9Y" }] });
    await createSection(coach, "prevent", { title: "Not ready", published: false, exercises: [{ name: "Draft one" }] });

    const known = await knownExercises({ trackId: TRACK_A, date: "2027-01-12", except: editing.id });
    expect(known.practices.map((p) => [p.id === near.id, p.exercises.map((e) => e.name)])).toEqual([[true, ["Parry 4"]], [false, ["Parry 4", "Beat attack"]]]);
    expect(known.library).toMatchObject([{ name: "Coupé", themeId: blade, sets: "2" }]);
    const list = uniqueKnown(known);
    expect(list.map((e) => [e.name, e.sets])).toEqual([["Parry 4", "4"], ["Beat attack", ""], ["Coupé", "2"], ["Heel raise", "2"]]);
    // The body area wins over a set that mixes areas, so the exercise arrives with its subcategory.
    expect(list[3]).toMatchObject({ ...idOf(c, "injury-prevention", "ankles-feet"), links: [{ url: "https://youtu.be/kTw05gC2T9Y" }] });
    await expect(knownExercises({ trackId: TRACK_A, date: "soon" })).rejects.toMatchObject({ status: 400 });
    await expect(knownExercises({ trackId: null, date: "2027-01-12" })).rejects.toMatchObject({ status: 400 });
  });
});

describe("themes coaches manage", () => {
  it("changing one thing keeps the rest: renaming, archiving and restoring never reset the color or description", async () => {
    const coach = await makeUser();
    const t = await createTheme(coach, { weapon: "all", name: "Mental game", color: "#be185d", description: "Focus and routines." });
    const cat = await createCategory(coach, { themeId: t.id, name: "Routines", description: "Before a bout." });
    await updateTheme(coach, t.id, { name: "Mind" });
    await updateTheme(coach, t.id, { archived: true });
    await updateTheme(coach, t.id, { archived: false });
    await updateCategory(coach, cat.id, { archived: true });
    await updateCategory(coach, cat.id, { archived: false });
    const mine = (await getCurriculum()).themes.find((x) => x.id === t.id)!;
    expect(mine).toMatchObject({ name: "Mind", color: "#be185d", description: "Focus and routines.", archived: false });
    expect(mine.categories).toMatchObject([{ name: "Routines", description: "Before a bout.", archived: false }]);
    await expect(updateTheme(coach, t.id, { color: "red" })).rejects.toThrow();
  });

  it("keeps the order a coach chose, for themes and for subcategories", async () => {
    const coach = await makeUser();
    const all = (await getCurriculum()).themes.filter((t) => t.weapon === "all");
    const flipped = [...all].reverse().map((t) => t.id);
    await setCurriculumOrder(coach, { kind: "themes", ids: flipped });
    expect((await getCurriculum()).themes.filter((t) => t.weapon === "all").map((t) => t.id)).toEqual(flipped);
    const blade = all.find((t) => t.key === "blade-work")!;
    const subs = [...blade.categories].reverse().map((k) => k.id);
    await setCurriculumOrder(coach, { kind: "categories", ids: subs });
    expect((await getCurriculum()).themes.find((t) => t.id === blade.id)!.categories.map((k) => k.id)).toEqual(subs);
  });

  it("starting themes are added once and never overwrite a coach's change", async () => {
    const coach = await makeUser();
    const before = await getCurriculum();
    expect(before.themes.filter((t) => t.weapon === "all").map((t) => t.key)).toEqual(["warm-up", "footwork-distance", "conditioning", "blade-work", "tactics", "bouting-competition", "injury-prevention", "cool-down"].sort((a, b) => before.themes.findIndex((t) => t.key === a) - before.themes.findIndex((t) => t.key === b)));
    const warm = before.themes.find((t) => t.key === "warm-up")!;
    await updateTheme(coach, warm.id, { name: "Getting ready", color: "#0369a1" });
    for (const s of seedStatements("0007_sets_and_reps_content.sql", 'INSERT INTO "curriculum_')) await getDb().execute(sql.raw(s));
    const after = await getCurriculum();
    expect(after.themes).toHaveLength(before.themes.length);
    expect(after.themes.find((t) => t.id === warm.id)).toMatchObject({ name: "Getting ready", color: "#0369a1" });
  });
});

describe("the practice log", () => {
  it("lists drafts, published and canceled practices with everything that was written about them", async () => {
    const coach = await makeUser();
    const c = await getCurriculum();
    await add(coach, practiceDoc({ date: "2026-11-09", title: "Older format" }));
    await publishAll(coach);
    await add(coach, exerciseDoc("2027-01-11", [["Lunge", idOf(c, "footwork-distance").themeId, { sets: "3", reps: "8" }]]));
    const csv = logCsv(await listTrackEvents(TRACK_A), await getCurriculum());
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(1 + 11 + 1);
    expect(lines[1]).toContain("2026-11-09,Mon,Older format,Published,Warm-up,,Dynamic warm-up");
    expect(lines[lines.length - 1]).toContain("2027-01-11,Mon,Practice 2027-01-11,Draft,Footwork and distance,,Lunge,3,8");
    expect(csv).toContain(SECRET); // coach-only file: private notes are part of it
  });
});

describe("starting pages for Injury Care and Resources", () => {
  const seed = async () => {
    for (const s of seedStatements("0007_sets_and_reps_content.sql", 'INSERT INTO "page_sections"')) await getDb().execute(sql.raw(s));
  };

  it("are valid, so a coach can open and save each one unchanged", async () => {
    await seed();
    const all = await listSections();
    expect(all.length).toBeGreaterThan(20);
    for (const s of all) {
      const input = { ...s, videos: s.videos.map((v) => ({ title: v.title, url: v.id })) };
      const parsed = sectionInputSchema.safeParse(input);
      expect(parsed.error?.issues ?? [], `${s.page}/${s.key}`).toEqual([]);
      expect({ ...s, ...parsed.data }).toEqual(s);
      if (s.published) expect(s.body.trim() || s.links.length || s.videos.length || s.exercises.length, `${s.page}/${s.key}`).toBeTruthy();
    }
  });

  it("file every prevention area under a subcategory of the same name, and publish no private notes", async () => {
    await seed();
    const c = await getCurriculum();
    const injury = c.themes.find((t) => t.key === "injury-prevention")!;
    const areas = await getPublicSections("prevent");
    for (const k of injury.categories) expect(areas.find((a) => a.key === k.key), k.key).toMatchObject({ title: k.name });
    const recover = await getPublicSections("recover");
    expect(recover[0].key).toBe("get-help");
    expect(recover.some((s) => s.key === "athletic-trainer")).toBe(false); // waits for the trainer's name and hours
    const notes = (await listSections()).map((s) => s.coachNote).filter(Boolean);
    expect(notes.length).toBeGreaterThan(0);
    const pub = JSON.stringify([areas, recover, await getPublicSections("resources")]);
    for (const n of notes) expect(pub).not.toContain(n);
  });

  it("load once and keep a coach's edit", async () => {
    await seed();
    await getDb().execute(sql`UPDATE page_sections SET body = 'My own words' WHERE page = 'prevent' AND key = 'knees'`);
    const n = (await listSections()).length;
    await seed();
    const all = await listSections();
    expect(all).toHaveLength(n);
    expect(all.find((s) => s.key === "knees")!.body).toBe("My own words");
  });
});

describe("the demo season", () => {
  it("shows the short format in every practice and leaves nothing behind when removed", async () => {
    const admin = await makeUser("admin");
    const before = await getCurriculum();
    const loaded = await loadDemoData(admin);
    expect(loaded).toMatchObject({ alreadyLoaded: false, events: 13, templates: 1, seasons: 1 });
    expect(await loadDemoData(admin)).toMatchObject({ alreadyLoaded: true });
    const rows = (await getDb().execute<{ id: string }>(sql`SELECT id FROM events WHERE is_demo AND kind IN ('practice', 'recovery')`)).rows;
    expect(rows).toHaveLength(9);
    for (const { id } of rows) {
      const ev = (await getEvent(id))!;
      expect(hasDetailed(ev.blocks), ev.title).toBe(false);
      const list = toExercises(ev.blocks, before);
      expect(list).toHaveLength(ev.blocks.length);
      expect(list.every((e) => e.theme.id && e.category), ev.title).toBe(true);
    }
    await removeDemoData(admin);
    expect(await getCurriculum()).toEqual(before);
    const left = (await getDb().execute<{ n: number }>(sql`SELECT ((SELECT count(*) FROM events) + (SELECT count(*) FROM drills) + (SELECT count(*) FROM templates) + (SELECT count(*) FROM public_events) + (SELECT count(*) FROM seasons WHERE is_demo))::int AS n`)).rows[0].n;
    expect(left).toBe(0);
  });
});
