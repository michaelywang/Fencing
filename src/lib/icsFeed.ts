/**
 * iCalendar (RFC 5545) feed of the PUBLISHED schedule, so students and
 * families can subscribe once on their phones. Built only from public
 * projections (never from private drafts), with the permanent logical event
 * id as UID so moves, time changes and cancellations update in place.
 */
import type { PublicEvent } from "./projection";
import { EVENT_KIND_LABEL } from "./constants";
import { addDays, formatClock, timeToMinutes, zonedTimeToUtc } from "./dates";
import { displayTitle } from "./practice";

export interface IcsOptions {
  calendarName: string;
  /** Absolute site origin for event links, e.g. https://glfencing.vercel.app */
  baseUrl: string;
  timezone: string;
}

/** TEXT value escaping (RFC 5545 §3.3.11). */
export function icsEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const encoder = new TextEncoder();

/** Folds a content line at 75 octets without splitting a UTF-8 character (§3.1). */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  let limit = 75;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (size + n > limit) {
      parts.push(current);
      current = "";
      size = 0;
      limit = 74; // continuation lines start with one space
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const dateValue = (iso: string) => iso.replace(/-/g, "");

const isCompetition = (e: PublicEvent) => e.kind === "meet" || e.kind === "tournament";

function summary(e: PublicEvent): string {
  let title = displayTitle(e);
  if ((e.kind === "practice" || e.kind === "recovery") && !title.toLowerCase().includes(EVENT_KIND_LABEL[e.kind].toLowerCase())) title = `${EVENT_KIND_LABEL[e.kind]}: ${title}`;
  if (isCompetition(e) && e.meet?.teams && e.meet.teams !== "both") title += e.meet.teams === "boys" ? " (boys)" : " (girls)";
  if (e.status === "canceled") return `CANCELED: ${title}`;
  if (e.confirmation === "tentative") return `(Tentative) ${title}`;
  return title;
}

function where(e: PublicEvent): string {
  const loc = e.location ? [e.location.name, e.location.address].filter(Boolean).join(", ") : "";
  return loc || e.meet?.address || e.locationNote || "";
}

function description(e: PublicEvent, url: string): string {
  const lines: string[] = [];
  if (e.status === "canceled") lines.push(`Canceled${e.cancelReason ? `: ${e.cancelReason}` : "."}`);
  if (e.notice?.text) lines.push(`Update: ${e.notice.text}`);
  if (e.meet) {
    if (e.meet.reportTime) lines.push(`Report by ${formatClock(e.meet.reportTime)}`);
    if (e.meet.busDepart) lines.push(`Bus leaves ${formatClock(e.meet.busDepart)}`);
    if (e.meet.busReturn) lines.push(`Bus back about ${formatClock(e.meet.busReturn)}`);
  }
  if (e.announcement) lines.push(e.announcement);
  if (e.locationNote && e.location) lines.push(e.locationNote);
  lines.push(`Details: ${url}`);
  return lines.join("\n");
}

/** The lines of one VEVENT (unfolded). */
export function eventLines(e: PublicEvent, opts: IcsOptions): string[] {
  const tz = e.timezone || opts.timezone;
  const url = `${opts.baseUrl}/e/${e.id}`;
  const out = ["BEGIN:VEVENT", `UID:${e.id}@gl-fencing`];
  const stamp = Number.isNaN(Date.parse(e.publishedAt)) ? new Date(0) : new Date(e.publishedAt);
  out.push(`DTSTAMP:${utcStamp(stamp)}`, `LAST-MODIFIED:${utcStamp(stamp)}`);
  if (e.startTime) {
    const start = zonedTimeToUtc(e.date, e.startTime, tz);
    let end: Date;
    if (e.endTime && timeToMinutes(e.endTime) > timeToMinutes(e.startTime)) end = zonedTimeToUtc(e.date, e.endTime, tz);
    else if (e.endTime) end = zonedTimeToUtc(addDays(e.date, 1), e.endTime, tz); // past midnight
    else end = new Date(start.getTime() + (e.targetMinutes > 0 ? e.targetMinutes : 120) * 60_000);
    out.push(`DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(end)}`);
  } else {
    out.push(`DTSTART;VALUE=DATE:${dateValue(e.date)}`, `DTEND;VALUE=DATE:${dateValue(addDays(e.date, 1))}`);
  }
  out.push(`SUMMARY:${icsEscape(summary(e))}`);
  const loc = where(e);
  if (loc) out.push(`LOCATION:${icsEscape(loc)}`);
  out.push(`DESCRIPTION:${icsEscape(description(e, url))}`);
  out.push(`URL:${url}`);
  out.push(`STATUS:${e.status === "canceled" ? "CANCELLED" : e.confirmation === "tentative" ? "TENTATIVE" : "CONFIRMED"}`);
  out.push(`CATEGORIES:${icsEscape(EVENT_KIND_LABEL[e.kind])}`);
  out.push("TRANSP:OPAQUE", "END:VEVENT");
  return out;
}

export function buildIcs(events: readonly PublicEvent[], opts: IcsOptions): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GL Fencing//Team calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEscape(opts.calendarName)}`,
    `X-WR-TIMEZONE:${opts.timezone}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT3H",
    "X-PUBLISHED-TTL:PT3H",
  ];
  for (const e of events) lines.push(...eventLines(e, opts));
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
