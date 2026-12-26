/**
 * The coach's practice log as a spreadsheet: one row per exercise, with its
 * theme, sets, reps and footnote. Practices from the older, longer format keep
 * everything that was written about them in the last column.
 */
import { PLAN_KINDS } from "./constants";
import { toCsv } from "./csv";
import type { Curriculum } from "./curriculum";
import { formatWeekdayShort } from "./dates";
import { exerciseText, longerText, themeOf } from "./exercises";
import { displayTitle } from "./practice";
import type { EventRecord } from "./view";
import { WEAPON_LABEL } from "./weapons";

export const LOG_COLUMNS = [
  "Date",
  "Day",
  "Practice",
  "Status",
  "Theme",
  "Subcategory",
  "Exercise",
  "Sets",
  "Reps",
  "What one rep is",
  "Description",
  "Who",
  "Did it happen",
  "Links",
  "Note for coaches",
  "Notes about the practice",
  "Older, longer text",
] as const;

type LogEvent = Pick<EventRecord, "id" | "date" | "startTime" | "kind" | "title" | "theme" | "meet" | "status" | "publication" | "blocks" | "privateNotes" | "completedNotes" | "announcement" | "objectives">;

const statusOf = (e: LogEvent) => (e.status === "canceled" ? "Canceled" : e.publication === "draft" ? "Draft" : e.publication === "changed" ? "Published, with changes not published yet" : "Published");

/** Practices with something to log, oldest first. */
export function logEvents<E extends LogEvent>(events: readonly E[]): E[] {
  return events.filter((e) => PLAN_KINDS.includes(e.kind) || e.blocks.length > 0).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
}

export function logRows(events: readonly LogEvent[], curriculum: Curriculum | null | undefined): string[][] {
  const rows: string[][] = [];
  for (const e of logEvents(events)) {
    const head = [e.date, formatWeekdayShort(e.date), displayTitle(e), statusOf(e)];
    const about = [
      ["Focus", e.theme.trim() && e.theme.trim() !== displayTitle(e) ? e.theme : ""],
      ["Objectives", e.objectives.join("\n")],
      ["Announcement", e.announcement],
      ["Before practice", e.privateNotes],
      ["After practice", e.completedNotes],
    ]
      .filter(([, text]) => text.trim())
      .map(([label, text]) => `${label}: ${text.trim()}`)
      .join("\n");
    const blocks = [...e.blocks].sort((a, b) => a.start - b.start);
    if (!blocks.length) rows.push([...head, ...Array(11).fill(""), about, ""]);
    blocks.forEach((b, i) => {
      const text = exerciseText(b);
      const filed = themeOf(b, curriculum);
      const longer = longerText(b);
      rows.push([
        ...head,
        filed?.theme.name ?? "",
        filed?.category?.name ?? "",
        text.name,
        text.sets,
        text.reps,
        text.repsNote,
        text.description,
        b.scope === "shared" ? "Everyone" : b.weapons.map((w) => WEAPON_LABEL[w]).join(", "),
        b.done === true ? "Yes" : b.done === false ? "Skipped" : "",
        b.links.map((l) => l.url).join("\n"),
        b.privateNotes,
        i === 0 ? about : "",
        longer.map((l) => `${l.label}: ${l.text}`).join("\n"),
      ]);
    });
  }
  return rows;
}

export const logCsv = (events: readonly LogEvent[], curriculum: Curriculum | null | undefined): string => toCsv([LOG_COLUMNS, ...logRows(events, curriculum)]);
