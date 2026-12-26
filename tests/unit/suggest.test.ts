import { describe, expect, it } from "vitest";
import { lastWithTheme, searchKnown, uniqueKnown, type KnownExercise, type KnownExercises } from "@/lib/suggest";

const known = (name: string, themeId: string | null, more: Partial<KnownExercise> = {}): KnownExercise => ({ name, description: "", sets: "", reps: "", repsNote: "", links: [], weapons: [], themeId, categoryId: null, ...more });

const all: KnownExercises = {
  practices: [
    { id: "p2", date: "2027-01-12", title: "Two", exercises: [known("Parry 4, direct riposte", "blade", { sets: "4" }), known("Partner mirror", "foot")] },
    { id: "p1", date: "2027-01-05", title: "One", exercises: [known("parry 4 direct riposte", "blade", { sets: "3" }), known("Jog", "warm")] },
  ],
  library: [{ ...known("Partner Mirror", "foot", { sets: "9" }), drillId: "d1", version: 1 }, { ...known("Flèche", "blade"), drillId: "d2", version: 3 }],
  prevention: [{ title: "Ankles and feet", exercises: [known("One-leg balance", "injury")] }],
};

describe("exercise suggestions", () => {
  it("offers every exercise once, from the latest practice that had it", () => {
    const list = uniqueKnown(all);
    expect(list.map((s) => s.name)).toEqual(["Parry 4, direct riposte", "Partner mirror", "Jog", "Flèche", "One-leg balance"]);
    expect(list[0]).toMatchObject({ sets: "4", from: { date: "2027-01-12" } });
    expect(list[3]).toMatchObject({ from: { place: "library" }, drill: { drillId: "d2", version: 3 } });
    expect(list[4].from).toEqual({ place: "prevention", area: "Ankles and feet" });
  });

  it("matches every word, ignoring accents and capitals, and puts the current theme first", () => {
    const list = uniqueKnown(all);
    expect(searchKnown(list, "FLECHE").map((s) => s.name)).toEqual(["Flèche"]);
    expect(searchKnown(list, "ripo parry").map((s) => s.name)).toEqual(["Parry 4, direct riposte"]);
    expect(searchKnown(list, "xyz")).toEqual([]);
    expect(searchKnown(list, "p").map((s) => s.name)[0]).toBe("Parry 4, direct riposte");
    expect(searchKnown(list, "p", { themeId: "foot" })[0].name).toBe("Partner mirror");
  });

  it("with nothing typed, offers the theme's own exercises that are not in the practice yet", () => {
    const list = uniqueKnown(all);
    expect(searchKnown(list, "", { themeId: "blade" }).map((s) => s.name)).toEqual(["Parry 4, direct riposte", "Flèche"]);
    expect(searchKnown(list, "", { themeId: "blade", skip: ["PARRY 4 direct riposte"] }).map((s) => s.name)).toEqual(["Flèche"]);
    expect(searchKnown(list, "")).toEqual([]);
  });

  it("finds the last practice before a date that worked on a theme", () => {
    expect(lastWithTheme(all, "blade", "2027-01-12")?.practice.id).toBe("p1");
    expect(lastWithTheme(all, "foot", "2027-01-12")).toBeNull();
  });
});
