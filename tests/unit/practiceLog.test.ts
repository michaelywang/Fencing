import { describe, expect, it } from "vitest";
import { aiImportPrompt } from "@/lib/aiPrompt";
import { toCsv } from "@/lib/csv";
import { emptyBlock } from "@/lib/exercises";
import { LOG_COLUMNS, logCsv, logRows } from "@/lib/practiceLog";
import { eventDocSchema } from "@/lib/schemas";
import { curriculum } from "./curriculum";

const event = (id: string, date: string, more: Record<string, unknown> = {}) => ({ id, publication: "published" as const, ...eventDocSchema.parse({ kind: "practice", date, startTime: "17:30", ...more }) });
const cell = (row: string[], column: (typeof LOG_COLUMNS)[number]) => row[LOG_COLUMNS.indexOf(column)];

describe("practice log spreadsheet", () => {
  const rows = logRows(
    [
      event("b", "2027-01-12", { title: "Second", publication: "draft" }),
      {
        ...event("a", "2027-01-04", { title: "First", announcement: "Bring water", privateNotes: "Before", completedNotes: "After" }),
        blocks: [
          emptyBlock({ id: "y", start: 1, title: "TECHNIQUE | Parry 4", category: "technical", scope: "weapon", weapons: ["foil", "epee"], steps: ["Extend", "Parry"], done: false }),
          emptyBlock({ id: "x", start: 0, title: "Mirror", themeId: "t-foot", categoryId: "c-rhythm", sets: "3", reps: "2", repsNote: "width of the gym", summary: "One leads.", done: true }),
        ],
      },
    ],
    curriculum,
  );

  it("has one row per exercise, oldest practice first", () => {
    expect(rows.map((r) => [cell(r, "Date"), cell(r, "Day"), cell(r, "Exercise")])).toEqual([
      ["2027-01-04", "Mon", "Mirror"],
      ["2027-01-04", "Mon", "Parry 4"],
      ["2027-01-12", "Tue", ""],
    ]);
    expect(rows.every((r) => r.length === LOG_COLUMNS.length)).toBe(true);
    expect(["Theme", "Subcategory", "Sets", "Reps", "What one rep is", "Description", "Who", "Did it happen"].map((c) => cell(rows[0], c as (typeof LOG_COLUMNS)[number]))).toEqual(["Footwork", "Rhythm", "3", "2", "width of the gym", "One leads.", "Everyone", "Yes"]);
  });

  it("keeps the longer text of older practices, and writes notes about a practice once", () => {
    expect(cell(rows[1], "Older, longer text")).toBe("Steps: 1. Extend\n2. Parry");
    expect([cell(rows[1], "Who"), cell(rows[1], "Did it happen")]).toEqual(["Foil, Épée", "Skipped"]);
    expect(cell(rows[0], "Notes about the practice")).toBe("Announcement: Bring water\nBefore practice: Before\nAfter practice: After");
    expect(cell(rows[1], "Notes about the practice")).toBe("");
  });

  it("is safe to open in a spreadsheet", () => {
    expect(toCsv([["=SUM(A1)", 'He said "hi"', "a,b", "-5", "plain"]])).toBe(`'=SUM(A1),"He said ""hi""","a,b",'-5,plain\r\n`);
    expect(logCsv([], curriculum)).toBe(`${LOG_COLUMNS.map((c) => (c.includes(",") ? `"${c}"` : c)).join(",")}\r\n`);
  });
});

describe("prompt for an AI assistant", () => {
  it("lists the team's current themes and subcategories", () => {
    const text = aiImportPrompt(curriculum);
    expect(text).toContain("- Footwork: Rhythm; Lunge");
    expect(text).toContain("- Attacking on the march (saber only): Compound attack");
    expect(text).not.toContain("Old theme");
  });
});
