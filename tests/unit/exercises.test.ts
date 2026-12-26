import { describe, expect, it } from "vitest";
import {
  combineMix,
  countSets,
  doseText,
  emptyBlock,
  groupByTheme,
  hasDetailed,
  hasWeaponWork,
  insertBlocks,
  isBlank,
  isDetailed,
  longerText,
  moveCategory,
  moveExercise,
  moveTheme,
  patchExercise,
  rollUp,
  setCount,
  simplifyBlocks,
  themeMix,
  themeOf,
  themePatch,
  themesByWeek,
  toExercises,
  typeForTheme,
  whoPatch,
} from "@/lib/exercises";
import type { Block } from "@/lib/schemas";
import { curriculum } from "./curriculum";

const ex = (id: string, title: string, themeId: string | null, start: number, more: Partial<Block> = {}) => emptyBlock({ id, title, themeId, start, ...more });
const names = (blocks: readonly Block[]) => groupByTheme(toExercises(blocks, curriculum)).flatMap((g) => g.subs.flatMap((s) => s.exercises.map((e) => e.name)));

/** A drill the way practices were written before: timed, with steps, repeated once per weapon. */
const timed = (id: string, weapon: "foil" | "epee" | "saber", more: Partial<Block> = {}) =>
  emptyBlock({
    id,
    scope: "weapon",
    weapons: [weapon],
    start: 30,
    duration: 20,
    category: "technical",
    title: "TECHNIQUE | PARRY 4 -> DIRECT RIPOSTE",
    notes: "Close the line first. Then extend and lunge.",
    steps: ["Partner extends", "Parry", "Riposte"],
    sets: "3 rounds",
    reps: "8 correct repetitions per partner",
    work: "30 s",
    links: [{ label: "Reference", url: "https://example.org/a" }],
    ...more,
  });

describe("exercises in the short form", () => {
  it("shows name, description, sets, reps and the footnote as they were typed", () => {
    const [e] = toExercises([ex("a", "Partner mirror", "t-foot", 0, { categoryId: "c-rhythm", summary: "One leads.", sets: "3", reps: "2", repsNote: "1 rep = the width of the gym, once for each partner" })], curriculum);
    expect(e).toMatchObject({ name: "Partner mirror", description: "One leads.", sets: "3", reps: "2", repsNote: "1 rep = the width of the gym, once for each partner", weapons: [], detailed: false });
    expect([e.theme.name, e.category?.name]).toEqual(["Footwork", "Rhythm"]);
  });

  it("writes a range with a dash, so a spreadsheet doesn't read it as a date", () => {
    const shown = toExercises([ex("a", "Push-ups", null, 0, { sets: "2-3", reps: "8 - 10 each side" }), timed("b", "foil", { sets: "3-5 rounds", reps: "6-8" })], curriculum);
    expect(shown.map((e) => [e.sets, e.reps])).toEqual([["2–3", "8–10 each side"], ["3–5", "6–8"]]);
  });

  it("words sets and reps", () => {
    expect(doseText({ sets: "3", reps: "10" })).toBe("3\u00a0×\u00a010");
    expect(doseText({ sets: "3", reps: "" })).toBe("3\u00a0sets");
    expect(doseText({ sets: "1", reps: "" })).toBe("1\u00a0set");
    expect(doseText({ sets: "", reps: "8" })).toBe("8\u00a0reps");
    expect(doseText({ sets: "", reps: "6 bouts" })).toBe("6 bouts");
    expect(doseText({ sets: "", reps: "" })).toBe("");
  });

  it("groups by theme and subcategory, with exercises that have no subcategory first", () => {
    const list = toExercises(
      [ex("a", "Jog", "t-warm", 0), ex("b", "Lunge", "t-foot", 1, { categoryId: "c-lunge" }), ex("c", "Parry 4", "t-blade", 2), ex("d", "Any footwork", "t-foot", 3), ex("e", "Mirror", "t-foot", 4, { categoryId: "c-rhythm" })],
      curriculum,
    );
    const groups = groupByTheme(list);
    expect(groups.map((g) => [g.theme.name, g.count])).toEqual([["Getting warm", 1], ["Footwork", 3], ["Blade work", 1]]);
    expect(groups[1].subs.map((s) => [s.category?.name ?? null, s.exercises.map((e) => e.name)])).toEqual([[null, ["Any footwork"]], ["Lunge", ["Lunge"]], ["Rhythm", ["Mirror"]]]);
    expect(themeMix(list).map((m) => m.sets)).toEqual([1, 3, 1]);
    expect(hasWeaponWork(list)).toBe(false);
  });

  it("counts sets by the number they start with, and one for an exercise without any", () => {
    const counts = { "3": 3, "3–4": 3, "3-4": 3, "10": 10, x3: 3, "~4": 4, "2 x 4 min": 2, "3 short rounds": 3, "3 sets": 3, "1 round": 1, "": 1, "0": 1, "each side": 1, "5 min": 1, "5'": 1, "30s": 1, "10 minutes": 1, "2:30": 1, "12:30": 1, "1.5": 1, "2027": 1 };
    expect(Object.fromEntries(Object.keys(counts).map((k) => [k, setCount(k)]))).toEqual(counts);
    expect([countSets(1), countSets(3), countSets(1240)]).toEqual(["1 set", "3 sets", "1,240 sets"]);
  });

  it("sizes the color bar by sets, not by the number of exercises", () => {
    const list = toExercises([ex("a", "March drill", "t-foot", 0, { sets: "10", reps: "1" }), ex("b", "Parry 4", "t-blade", 1, { sets: "3", reps: "10" }), ex("c", "Parry 6", "t-blade", 2)], curriculum);
    expect(themeMix(list).map((m) => [m.theme.name, m.sets])).toEqual([["Footwork", 10], ["Blade work", 4]]);
  });

  it("ignores a subcategory that belongs to another theme", () => {
    expect(themeOf({ title: "x", category: "technical", themeId: "t-foot", categoryId: "c-parry" }, curriculum)?.category).toBeNull();
  });
});

describe("practices from the longer, timed format", () => {
  it("shortens a drill without changing what is stored", () => {
    const block = timed("f", "foil");
    const copy = structuredClone(block);
    const [e] = toExercises([block], curriculum);
    expect(e).toMatchObject({ name: "Parry 4 → Direct Riposte", description: "Close the line first.", sets: "3", reps: "8", repsNote: "correct repetitions per partner", links: [], detailed: true });
    expect(block).toEqual(copy);
    expect(longerText(block).map((l) => l.label)).toEqual(["Note", "Steps", "Work"]);
  });

  it("shows a drill once when every weapon did the same thing at the same time", () => {
    const all = toExercises([timed("f", "foil"), timed("e", "epee"), timed("s", "saber")], curriculum);
    expect(all).toHaveLength(1);
    expect(all[0].weapons).toEqual([]);
    expect(all[0].ids.sort()).toEqual(["e", "f", "s"]);
    const two = toExercises([timed("f", "foil"), timed("e", "epee"), timed("s", "saber", { reps: "5" })], curriculum);
    expect(two.map((e) => e.weapons)).toEqual([["foil", "epee"], ["saber"]]);
  });

  it("files a drill without a theme by its type, following a renamed theme, and leaves out logistics", () => {
    const at = (category: Block["category"], title = "Something", duration = 5) => themeOf({ title, category, duration }, curriculum);
    expect(at("warmup")?.theme.name).toBe("Getting warm");
    expect(at("bouting")?.theme).toMatchObject({ id: null, name: "Bouting" }); // no such theme here
    expect(at("other", "PREHAB | Ankle circles")?.theme.name).toBe("Injury prevention");
    expect(at("other", "Water break")).toBeNull();
    expect(at("other", "Watermelon game")?.theme.name).toBe("Other");
    // A new exercise without a theme keeps its place, whatever it is called.
    expect(at("other", "Break falls", 1)?.theme.name).toBe("Other");
    expect(at("break")).toBeNull();
    expect(at("equipment")).toBeNull();
  });

  it("gives a theme the matching block type, and anything else the type other", () => {
    expect([typeForTheme("warm-up"), typeForTheme("injury-prevention"), typeForTheme("march", "saber"), typeForTheme("new-theme"), typeForTheme(undefined)]).toEqual(["warmup", "conditioning", "technical", "other", "other"]);
  });

  it("knows which blocks are in the longer format", () => {
    expect(isDetailed(ex("a", "Jog", null, 0, { summary: "Easy pace.", sets: "2" }))).toBe(false);
    expect(isDetailed(ex("a", "TECHNIQUE | Parry 4", null, 0, { duration: 10 }))).toBe(true);
    // A new exercise keeps the bar a coach types in its name.
    expect(toExercises([ex("a", "HIIT | squats", null, 0)], curriculum)[0]).toMatchObject({ name: "HIIT | squats", detailed: false });
    expect(isDetailed(ex("a", "Parry 4", null, 0, { cues: ["Small"] }))).toBe(true);
    expect(hasDetailed([ex("a", "Jog", null, 0), ex("b", "Water", null, 1, { category: "break" })])).toBe(true);
    expect(hasDetailed([ex("a", "Jog", null, 0)])).toBe(false);
  });
});

describe("editing a practice", () => {
  const plan = () => [
    ex("w", "Jog", "t-warm", 0),
    ex("f1", "Mirror", "t-foot", 1, { categoryId: "c-rhythm" }),
    ex("f2", "Ladder", "t-foot", 2, { categoryId: "c-rhythm" }),
    ex("f3", "Lunge", "t-foot", 3, { categoryId: "c-lunge" }),
    ex("b", "Parry 4", "t-blade", 4),
  ];

  it("moves exercises, subcategories and themes one step", () => {
    expect(names(moveExercise(plan(), "f2", -1, curriculum))).toEqual(["Jog", "Ladder", "Mirror", "Lunge", "Parry 4"]);
    expect(names(moveExercise(plan(), "f1", -1, curriculum))).toEqual(["Jog", "Mirror", "Ladder", "Lunge", "Parry 4"]); // already first in its group
    expect(names(moveCategory(plan(), "c-lunge", -1, curriculum))).toEqual(["Jog", "Lunge", "Mirror", "Ladder", "Parry 4"]);
    const moved = moveTheme(plan(), "t-blade", -1, curriculum);
    expect(names(moved)).toEqual(["Jog", "Parry 4", "Mirror", "Ladder", "Lunge"]);
    expect(moved.map((b) => b.start)).toEqual([0, 1, 2, 3, 4]);
  });

  it("adds an exercise after another one, or at the end of its theme", () => {
    expect(names(insertBlocks(plan(), [ex("n", "Hop", "t-foot", 0, { categoryId: "c-rhythm" })], curriculum, "f1"))).toEqual(["Jog", "Mirror", "Hop", "Ladder", "Lunge", "Parry 4"]);
    expect(names(insertBlocks(plan(), [ex("n", "Skip", "t-warm", 0)], curriculum))).toEqual(["Jog", "Skip", "Mirror", "Ladder", "Lunge", "Parry 4"]);
  });

  it("turns an older drill into one short exercise when it is edited, and only that drill", () => {
    const blocks = [ex("w", "Jog", "t-warm", 0), timed("f", "foil", { privateNotes: "Foil note" }), timed("e", "epee"), timed("s", "saber", { privateNotes: "Saber note" }), timed("x", "saber", { start: 60, title: "TACTICS | Start fast" })];
    const id = toExercises(blocks, curriculum).find((e) => e.ids.length === 3)!.id;
    const out = patchExercise(blocks, id, { sets: "4" }, curriculum);
    expect(out).toHaveLength(3);
    const short = out.find((b) => b.id === id)!;
    expect(short).toMatchObject({ title: "Parry 4 → Direct Riposte", sets: "4", reps: "8", scope: "shared", weapons: [], steps: [], notes: "", work: "" });
    expect(short.privateNotes.split("\n").sort()).toEqual(["Foil note", "Saber note"]);
    expect(out.find((b) => b.id === "x")!.steps).toHaveLength(3);
  });

  it("simplifies a whole practice: one block per exercise, no logistics, in the order it is shown", () => {
    const out = simplifyBlocks([ex("w", "Jog", "t-warm", 0), ex("wb", "Water break", null, 25, { category: "break", duration: 10 }), timed("f", "foil"), timed("e", "epee"), timed("s", "saber")], curriculum);
    expect(out.map((b) => [b.title, b.start, isDetailed(b)])).toEqual([["Jog", 0, false], ["Parry 4 → Direct Riposte", 1, false]]);
    expect(out[1].themeId).toBe("t-blade"); // found through its type
  });

  it("does not store rows nobody filled in", () => {
    expect(isBlank(ex("a", "  ", "t-foot", 0))).toBe(true);
    expect(isBlank(ex("a", "", "t-foot", 0, { reps: "10" }))).toBe(false);
  });

  it("stores who an exercise is for, and starts one of a weapon's own theme with that weapon", () => {
    expect(whoPatch([])).toEqual({ scope: "shared", weapons: [] });
    expect(whoPatch(["foil", "epee", "saber"])).toEqual({ scope: "shared", weapons: [] });
    expect(whoPatch(["saber", "foil"])).toEqual({ scope: "weapon", weapons: ["foil", "saber"] });
    const march = curriculum.themes.find((t) => t.id === "t-march")!;
    expect(themePatch(march, "c-compound")).toMatchObject({ themeId: "t-march", categoryId: "c-compound", scope: "weapon", weapons: ["saber"], category: "technical" });
    expect(themePatch(march, null, ["foil"])).toMatchObject({ weapons: ["foil"] });
    expect(themePatch(null, null)).toMatchObject({ themeId: null, scope: "shared" });
  });
});

describe("rolling practices up by theme", () => {
  const practice = (id: string, date: string, blocks: Block[], more: Partial<{ status: string; kind: string }> = {}) => ({ id, date, kind: "practice", status: "scheduled", ...more, blocks });
  const season = [
    practice("p2", "2027-01-12", [ex("a", "Mirror", "t-foot", 0, { categoryId: "c-rhythm", sets: "4" }), ex("b", "Parry 5", "t-blade", 1, { scope: "weapon", weapons: ["saber"] })]),
    practice("p1", "2027-01-04", [ex("a", "Mirror", "t-foot", 0, { categoryId: "c-rhythm", sets: "3" }), ex("b", "Lunge", "t-foot", 1), ex("c", "Skipped one", "t-blade", 2, { done: false })]),
    practice("p3", "2027-01-05", [ex("a", "Mirror", "t-foot", 0)], { status: "canceled" }),
    practice("m1", "2027-01-06", [ex("a", "Meet warm-up", "t-warm", 0)], { kind: "meet" }),
  ];

  it("adds up the sets of each theme and keeps the latest version of each exercise", () => {
    const r = rollUp(season, curriculum);
    expect([r.sets, r.count, r.practices]).toEqual([9, 4, 2]);
    expect(r.themes.map((t) => [t.theme.name, t.sets, t.practices])).toEqual([["Footwork", 8, 2], ["Blade work", 1, 1]]);
    expect(r.themes[0].description).toBe("Footwork in a line.");
    const [rhythm, none] = r.themes[0].categories;
    expect([rhythm.category?.name, rhythm.sets]).toEqual(["Rhythm", 7]);
    expect(rhythm.exercises).toHaveLength(1);
    expect(rhythm.exercises[0]).toMatchObject({ name: "Mirror", sets: "4", times: 2, lastDate: "2027-01-12", lastId: "p2" });
    expect([none.category, none.sets]).toEqual([null, 1]);
  });

  it("puts the theme with the most sets first, also when another has more exercises", () => {
    const day = practice("p4", "2027-01-13", [ex("a", "Lunge", "t-foot", 0), ex("b", "Recover", "t-foot", 1), ex("c", "Parry 4", "t-blade", 2, { sets: "5" })]);
    expect(rollUp([day], curriculum).themes.map((t) => [t.theme.name, t.sets])).toEqual([["Blade work", 5], ["Footwork", 2]]);
  });

  it("follows one weapon: everyone's exercises plus its own", () => {
    expect(rollUp(season, curriculum, "foil").themes.map((t) => t.theme.name)).toEqual(["Footwork"]);
    expect(rollUp(season, curriculum, "saber").count).toBe(4);
  });

  it("counts each week, with a row for every current theme", () => {
    const rows = themesByWeek(season, curriculum, ["2027-01-04", "2027-01-11"]);
    const by = Object.fromEntries(rows.map((r) => [r.theme.name, r.sets]));
    expect(by).toMatchObject({ Footwork: [4, 4], "Blade work": [0, 1], "Injury prevention": [0, 0] });
    expect(rows.find((r) => r.theme.name === "Footwork")?.total).toBe(8);
    expect(by["Old theme"]).toBeUndefined();
  });

  it("adds color bars together in the coach's theme order", () => {
    const mixes = season.slice(0, 2).map((p) => themeMix(toExercises(p.blocks, curriculum)));
    expect(combineMix(mixes, curriculum).map((m) => [m.theme.name, m.sets])).toEqual([["Footwork", 8], ["Blade work", 2]]);
  });
});
