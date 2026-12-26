import { describe, expect, it } from "vitest";
import { buildIcs, eventLines, foldLine, icsEscape } from "@/lib/icsFeed";
import { looksLikeAnchor, shiftSteps } from "@/lib/shift";
import { cleanAppearance, paletteCss, PRESETS, readableOn, resolvePalette } from "@/lib/appearance";
import { inferPhaseKind, isBreakPhase } from "@/lib/phases";
import type { PublicEvent } from "@/lib/projection";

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

  it("recognizes pre-competition days", () => {
    expect(looksLikeAnchor({ title: "Pre-meet bouting", theme: "" })).toBe(true);
    expect(looksLikeAnchor({ title: "Light day", theme: "pre tournament sharpening" })).toBe(true);
    expect(looksLikeAnchor({ title: "Prepare the parry", theme: "" })).toBe(false);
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
// Breaks
// ---------------------------------------------------------------------------
describe("break phases", () => {
  it("treats closures as breaks and hides old focus phases", () => {
    expect(inferPhaseKind("Winter recess")).toBe("break");
    expect(inferPhaseKind("Reliable first action")).toBe("focus");
    expect(isBreakPhase({ name: "Facility closed", kind: "focus" })).toBe(true);
    expect(isBreakPhase({ name: "Initiative", kind: "break" })).toBe(true);
    expect(isBreakPhase({ name: "Initiative", kind: "focus" })).toBe(false);
  });
});
