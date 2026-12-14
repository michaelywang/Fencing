import { describe, expect, it } from "vitest";
import { buildIcs, eventLines, foldLine, icsEscape } from "@/lib/icsFeed";
import { doseLabel, doseParts } from "@/lib/drillText";
import { dayMinutes, looksLikeAnchor, planMinutes, shiftSteps } from "@/lib/shift";
import { cleanAppearance, paletteCss, PRESETS, readableOn, resolvePalette } from "@/lib/appearance";
import { layoutPlan, type LayoutBlock } from "@/lib/planLayout";
import { computeTally, levelFor, type Curriculum } from "@/lib/curriculum";
import { inferPhaseKind, isBreakPhase } from "@/lib/phases";
import type { PublicEvent } from "@/lib/projection";
import type { Weapon } from "@/lib/weapons";

// ---------------------------------------------------------------------------
// Calendar subscription feed
// ---------------------------------------------------------------------------
function publicEvent(over: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: "11111111-2222-4333-8444-555555555555",
    kind: "practice",
    date: "2027-01-13",
    startTime: "17:25",
    endTime: "20:00",
    timezone: "America/New_York",
    title: "Blade offer, search and avoidance",
    confirmation: "confirmed",
    status: "scheduled",
    cancelReason: "",
    location: { name: "CMS Gold Gym", shortName: "Gold", address: "1 School Rd, Berkeley Heights" },
    locationNote: "",
    theme: "",
    intensity: 3,
    targetMinutes: 155,
    objectives: [],
    announcement: "Bring water; full kit.",
    equipment: [],
    weaponSummaries: { foil: "", epee: "", saber: "" },
    coachAssignments: null,
    levelNotes: { beginner: "", experienced: "" },
    meet: null,
    links: [],
    blocks: [],
    publishedAt: "2026-12-13T15:00:00.000Z",
    ...over,
  };
}
const opts = { calendarName: "GL Fencing", baseUrl: "https://example.test", timezone: "America/New_York" };
const unfold = (ics: string) => ics.replace(/\r\n /g, "");

describe("calendar feed (ICS)", () => {
  it("escapes text values", () => {
    expect(icsEscape("Bus 4:00, back ~7; bring\\kit\nwater")).toBe("Bus 4:00\\, back ~7\\; bring\\\\kit\\nwater");
  });

  it("folds long lines at 75 octets without splitting characters", () => {
    const line = "DESCRIPTION:" + "Épée ".repeat(40);
    const folded = foldLine(line);
    for (const part of folded.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });

  it("writes timed events in UTC (EST in January, EDT after the March change)", () => {
    const jan = eventLines(publicEvent(), opts);
    expect(jan).toContain("DTSTART:20270113T222500Z");
    expect(jan).toContain("DTEND:20270114T010000Z");
    const mar = eventLines(publicEvent({ date: "2027-03-15", startTime: "17:00", endTime: "19:00" }), opts);
    expect(mar).toContain("DTSTART:20270315T210000Z");
  });

  it("uses all-day dates, the logical id as UID, and marks cancellations", () => {
    const allDay = eventLines(publicEvent({ startTime: null, endTime: null, kind: "holiday", title: "Winter recess" }), opts);
    expect(allDay).toContain("DTSTART;VALUE=DATE:20270113");
    expect(allDay).toContain("DTEND;VALUE=DATE:20270114");
    const canceled = eventLines(publicEvent({ status: "canceled", cancelReason: "Snow day" }), opts);
    expect(canceled).toContain("UID:11111111-2222-4333-8444-555555555555@gl-fencing");
    expect(canceled).toContain("STATUS:CANCELLED");
    expect(canceled.find((l) => l.startsWith("SUMMARY:"))).toBe("SUMMARY:CANCELED: Practice: Blade offer\\, search and avoidance");
    expect(canceled.find((l) => l.startsWith("DESCRIPTION:"))).toContain("Canceled: Snow day");
  });

  it("includes meet logistics and a link to the public page", () => {
    const meet = publicEvent({ kind: "meet", title: "At Millburn", meet: { opponent: "Millburn", homeAway: "away", reportTime: null, busDepart: "15:30", busReturn: "19:45", address: "", details: "", teams: "girls" } });
    const ics = unfold(buildIcs([meet], opts));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("SUMMARY:At Millburn (girls)");
    expect(ics).toContain("Bus leaves 3:30 PM");
    expect(ics).toContain("Bus back about 7:45 PM");
    expect(ics).toContain("URL:https://example.test/e/11111111-2222-4333-8444-555555555555");
    expect(ics).toContain("LOCATION:CMS Gold Gym\\, 1 School Rd\\, Berkeley Heights");
  });
});

// ---------------------------------------------------------------------------
// Workout-style drill wording
// ---------------------------------------------------------------------------
describe("dose wording", () => {
  it("formats sets × reps and short work/rest like a workout card", () => {
    expect(doseParts({ sets: "3", reps: "5 each side", work: "30 s", rest: "15 s" })).toEqual({ main: "3 × 5 each side", timing: "30 s on / 15 s off" });
    expect(doseLabel({ sets: "4" })).toBe("4 sets");
    expect(doseLabel({ sets: "1" })).toBe("1 set");
    expect(doseLabel({ reps: "8" })).toBe("8 reps");
    expect(doseLabel({ rest: "20 s" })).toBe("rest 20 s");
    expect(doseLabel({})).toBe("");
  });

  it("keeps long free-text timing readable instead of 'X on / Y off'", () => {
    expect(doseParts({ work: "See the 1/2/3 patterns in steps", rest: "Reset to safe measure" }).timing).toBe("See the 1/2/3 patterns in steps · rest: Reset to safe measure");
  });
});

// ---------------------------------------------------------------------------
// Cancel-and-shift helpers
// ---------------------------------------------------------------------------
describe("shift helpers", () => {
  it("moves plans forward up to the dropped one", () => {
    expect(shiftSteps(["mon", "wed", "thu", "fri"], 2)).toEqual([
      { rowId: "mon", from: null },
      { rowId: "wed", from: "mon" },
      { rowId: "thu", from: "wed" },
    ]);
    expect(shiftSteps(["mon", "wed"], 0)).toEqual([]);
    expect(shiftSteps(["mon", "wed", "thu"], 9)).toHaveLength(3); // clamps to the last day
  });

  it("recognizes pre-competition days and measures plans", () => {
    expect(looksLikeAnchor({ title: "Pre-meet bouting", theme: "" })).toBe(true);
    expect(looksLikeAnchor({ title: "Light day", theme: "pre tournament sharpening" })).toBe(true);
    expect(looksLikeAnchor({ title: "Prepare the parry", theme: "" })).toBe(false);
    expect(planMinutes({ blocks: [{ start: 0, duration: 15 }, { start: 15, duration: 135 }], targetMinutes: 120 })).toBe(150);
    expect(planMinutes({ blocks: [], targetMinutes: 120 })).toBe(120);
    expect(dayMinutes({ startTime: "17:25", endTime: "20:00" })).toBe(155);
    expect(dayMinutes({ startTime: null, endTime: "20:00" })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Appearance
// ---------------------------------------------------------------------------
describe("appearance", () => {
  it("defaults to the GL scarlet and navy preset and applies valid overrides only", () => {
    expect(resolvePalette(null)).toEqual(PRESETS.gl.palette);
    const p = resolvePalette({ preset: "classic", colors: { foil: "#123ABC", saber: "purple" as string }, selection: "soft" });
    expect(p.colors.foil).toBe("#123abc");
    expect(p.colors.saber).toBe(PRESETS.classic.palette.colors.saber);
    expect(p.selection).toBe("soft");
  });

  it("cleans form input", () => {
    expect(cleanAppearance({ preset: "nope", colors: { foil: "#00ff00", evil: "#000000", epee: "red" }, selection: "x" })).toEqual({ preset: "gl", colors: { foil: "#00ff00" }, selection: "solid" });
  });

  it("picks readable text and emits CSS variables (soft selection only when chosen)", () => {
    expect(readableOn("#1d3a6e")).toBe("#ffffff");
    expect(readableOn("#fde68a")).toBe("#111827");
    const solid = paletteCss(resolvePalette(null));
    expect(solid).toContain("--color-foil:");
    expect(solid).not.toContain("aria-pressed");
    expect(paletteCss(resolvePalette({ selection: "soft" }))).toContain('[aria-pressed="true"]');
  });
});

// ---------------------------------------------------------------------------
// Student practice layout
// ---------------------------------------------------------------------------
const blk = (id: string, scope: "shared" | "weapon", weapons: Weapon[], start: number, duration: number, title: string, extra: Partial<LayoutBlock> = {}): LayoutBlock => ({ id, scope, weapons, start, duration, title, category: "technical", ...extra });

describe("practice layout", () => {
  const blocks = [
    blk("warm", "shared", [], 0, 15, "Warm-up"),
    blk("lf", "weapon", ["foil"], 15, 30, "Line drills"),
    blk("le", "weapon", ["epee"], 15, 30, "Line drills"),
    blk("ls", "weapon", ["saber"], 15, 30, "Line drills"),
    blk("f1", "weapon", ["foil"], 45, 10, "Parry 4"),
    blk("e1", "weapon", ["epee"], 45, 10, "Point ladder"),
    blk("s1", "weapon", ["saber"], 45, 10, "Attack on the march"),
    blk("lesson", "weapon", ["foil"], 45, 20, "Individual lessons", { allowOverlap: true }),
    blk("bout", "shared", [], 65, 20, "Bouting"),
  ];

  it("folds identical squad copies, groups parallel drills and attaches side activities", () => {
    const items = layoutPlan(blocks);
    expect(items.map((i) => i.type)).toEqual(["together", "together", "squads", "together"]);
    const lines = items[1];
    expect(lines.type === "together" && lines.who).toBe("squads");
    expect(lines.type === "together" && [lines.block.id, ...lines.block.mergedIds].sort()).toEqual(["le", "lf", "ls"]);
    expect(lines.type === "together" && lines.block.lanes).toEqual(["foil", "epee", "saber"]);
    const squads = items[2];
    expect(squads.type === "squads" && squads.lanes.map((l) => l.blocks.map((b) => b.id))).toEqual([["f1"], ["e1"], ["s1"]]);
    expect(squads.alongside.map((b) => b.id)).toEqual(["lesson"]);
  });

  it("shows only the reader's squad when one weapon is chosen", () => {
    const items = layoutPlan(blocks, ["epee"]);
    const squads = items.find((i) => i.type === "squads");
    expect(squads && squads.type === "squads" && squads.lanes.map((l) => l.weapon)).toEqual(["epee"]);
  });
});

// ---------------------------------------------------------------------------
// Curriculum roll-up and levels
// ---------------------------------------------------------------------------
const curriculum: Curriculum = {
  themes: [
    { id: "t-fw", weapon: "all", key: "footwork", name: "Footwork", description: "", color: "#334155", sortOrder: 1, archived: false, categories: [] },
    {
      id: "t-march",
      weapon: "saber",
      key: "march",
      name: "Attacking on the march",
      description: "",
      color: "#a6192e",
      sortOrder: 1,
      archived: false,
      categories: [{ id: "c-compound", themeId: "t-march", key: "compound", name: "Compound attack", description: "", sortOrder: 1, archived: false }],
    },
  ],
};

describe("curriculum roll-up", () => {
  const practice = (date: string, status = "scheduled", done: boolean | null = null) => ({
    date,
    kind: "practice",
    status,
    blocks: [
      { scope: "shared" as const, weapons: [], start: 0, title: "Ladder", category: "footwork", themeId: "t-fw", categoryId: null, done: null },
      { scope: "weapon" as const, weapons: ["saber" as Weapon], start: 15, title: "Feint 4, disengage, 3", category: "technical", themeId: "t-march", categoryId: "c-compound", done },
      { scope: "weapon" as const, weapons: ["foil" as Weapon], start: 15, title: "Unmapped foil drill", category: "technical", themeId: null, categoryId: null, done: null },
    ],
  });

  it("counts each drill once: past as done (unless skipped), future as planned, canceled not at all", () => {
    const events = [practice("2027-01-04"), practice("2027-01-05", "scheduled", false), practice("2027-01-20"), practice("2027-01-06", "canceled")];
    const all = computeTally(events, curriculum, { today: "2027-01-10", weapon: "all" });
    expect(all.practices).toBe(3);
    expect(all.done).toBe(3); // 2 footwork + 1 saber (the skipped one is not counted)
    expect(all.planned).toBe(2);
    expect(all.unmapped).toEqual({ done: 2, planned: 1 });
    const saber = computeTally(events, curriculum, { today: "2027-01-10", weapon: "saber" });
    const march = saber.lanes.find((l) => l.lane === "saber")!.themes[0];
    expect(march.categories).toEqual([{ categoryId: "c-compound", done: 1, planned: 1 }]);
    const foil = computeTally(events, curriculum, { today: "2027-01-10", weapon: "foil" });
    expect(foil.lanes.map((l) => l.lane)).toEqual(["all"]);
  });

  it("levels up with drills done", () => {
    expect(levelFor(0).name).toBe("Not started");
    expect(levelFor(5).name).toBe("Practicing");
    expect(levelFor(8).next).toEqual({ name: "Reinforced", at: 12, remaining: 4 });
    expect(levelFor(30).progress).toBe(1);
  });
});

describe("break phases", () => {
  it("treats closures as breaks and hides old focus phases", () => {
    expect(inferPhaseKind("Winter recess")).toBe("break");
    expect(inferPhaseKind("Reliable first action")).toBe("focus");
    expect(isBreakPhase({ name: "Facility closed", kind: "focus" })).toBe(true);
    expect(isBreakPhase({ name: "Initiative", kind: "break" })).toBe(true);
    expect(isBreakPhase({ name: "Initiative", kind: "focus" })).toBe(false);
  });
});
