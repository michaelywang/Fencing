/** Meet display helpers and checks (pure functions). Stored titles and values are never changed here. */
import { COMPETITION_KINDS, type EventKind, type HomeAway } from "./constants";
import { formatClock, timeToMinutes, type ClockTime } from "./dates";
import { TEAM_LABEL, teamsOf, type Team } from "./hub/results";

const KEEP_UPPER = new Set(["GL", "GLHS", "HS", "JV", "NJSIAA", "NJIFA", "MKA", "UCVTS", "NJ", "USA", "II", "III", "IV"]);
const SMALL = new Set(["at", "of", "the", "and", "in", "on", "for", "to", "vs"]);

/** "AT MORRIS CATHOLIC" → "At Morris Catholic". Titles that already use lower-case letters are returned unchanged. */
export function normalCase(title: string): string {
  if (/\p{Ll}/u.test(title) || !/\p{Lu}{2}/u.test(title)) return title;
  let first = true;
  return title.replace(/[\p{L}\p{N}’']+/gu, (word) => {
    const isFirst = first;
    first = false;
    if (KEEP_UPPER.has(word)) return word;
    const lower = word.toLowerCase();
    if (SMALL.has(lower) && !isFirst) return lower === "vs" ? "vs." : lower;
    const cased = lower.charAt(0).toUpperCase() + lower.slice(1);
    return (/^Mc\p{Ll}{2}/u.test(cased) ? `Mc${cased.charAt(2).toUpperCase()}${cased.slice(3)}` : cased) + (lower === "vs" ? "." : "");
  }).replace(/vs\.\./gi, (m) => m.slice(0, -1));
}

interface MeetLike {
  kind: EventKind;
  title: string;
  theme?: string;
  meet?: { opponent: string; homeAway: HomeAway | null; teams?: "both" | Team } | null;
}

/** Public title: normal capitalization, without an official "— BOYS VARSITY DUAL" ending (the teams are shown next to it). */
export function publicTitle(e: MeetLike): string {
  const stored = e.title.trim();
  if (!stored) return e.title;
  const m = COMPETITION_KINDS.includes(e.kind) ? /^(.+?)\s+[—–-]\s+(?:(BOYS|GIRLS)\s+)?VARSITY DUAL$/.exec(stored) : null;
  const sameTeam = m && (!m[2] || m[2].toLowerCase() === e.meet?.teams);
  return normalCase(m && sameTeam ? m[1] : stored);
}

export const isCompetition = (e: { kind: string }): boolean => (COMPETITION_KINDS as readonly string[]).includes(e.kind);

export function teamsLabel(teams: "both" | Team | undefined | null): string {
  return teamsOf(teams).map((t) => TEAM_LABEL[t]).join(" and ");
}

export interface MeetTime {
  key: "report" | "bus" | "start" | "back";
  label: string;
  /** Formatted time, or null when it has not been posted. */
  value: string | null;
}

interface TimedMeet {
  startTime: ClockTime | null;
  meet?: { homeAway: HomeAway | null; reportTime: ClockTime | null; busDepart: ClockTime | null; busReturn: ClockTime | null } | null;
}

/** The times families need, in order. Home meets have no bus. */
export function meetTimes(e: TimedMeet): MeetTime[] {
  const f = (t: ClockTime | null | undefined) => (t ? formatClock(t) : null);
  const out: MeetTime[] = [{ key: "report", label: "Report", value: f(e.meet?.reportTime) }];
  const home = e.meet?.homeAway === "home";
  if (!home) out.push({ key: "bus", label: "Bus leaves", value: f(e.meet?.busDepart) });
  out.push({ key: "start", label: "Start", value: f(e.startTime) });
  if (!home) out.push({ key: "back", label: "Back at GL (estimated)", value: f(e.meet?.busReturn) });
  return out;
}

/** Where an event is: venue name and address (either may be blank). */
export function placeOf(e: { location: { name: string; address: string } | null; locationNote: string; meet?: { address: string } | null }): { name: string; address: string } {
  return { name: e.location?.name || e.locationNote || "", address: e.location?.address || e.meet?.address || "" };
}

export function mapUrl(place: { name: string; address: string }): string | null {
  const q = [place.name, place.address].filter(Boolean).join(", ");
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

// ---------------------------------------------------------------------------
// "Needs attention" (coach Meets page)
// ---------------------------------------------------------------------------

interface ClockMention {
  text: string;
  /** Minutes after midnight this text can mean ("4:15" without AM/PM can mean two times). */
  minutes: number[];
}

/** Clock times written in free text: "5:15 PM", "6 p.m.", "16:00", "4:15". */
export function clockMentions(text: string): ClockMention[] {
  const out: ClockMention[] = [];
  const re = /(?<![\d/:.-])(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?\s?m\b\.?|(?<![\d/:.-])(\d{1,2}):([0-5]\d)(?![\d:])/gi;
  for (const m of text.matchAll(re)) {
    if (m[3]) {
      const h = Number(m[1]);
      if (h < 1 || h > 12) continue;
      out.push({ text: m[0].trim(), minutes: [((h % 12) + (m[3].toLowerCase() === "p" ? 12 : 0)) * 60 + Number(m[2] ?? 0)] });
    } else {
      const h = Number(m[4]);
      if (h > 23) continue;
      const min = h * 60 + Number(m[5]);
      out.push({ text: m[0].trim(), minutes: h >= 1 && h <= 12 && !m[4].startsWith("0") ? [min, (min + 720) % 1440] : [min] });
    }
  }
  return out;
}

interface AttentionEvent extends TimedMeet {
  kind: EventKind;
  endTime: ClockTime | null;
  announcement: string;
  location: { name: string; address: string } | null;
  locationNote: string;
  meet?: (NonNullable<TimedMeet["meet"]> & { address: string }) | null;
}

/** What a coach should fix on an upcoming published meet. Empty = nothing. */
export function attentionIssues(e: AttentionEvent): string[] {
  if (!isCompetition(e)) return [];
  const out: string[] = [];
  const away = e.meet?.homeAway === "away" || e.meet?.homeAway === "neutral";
  const missing = [!e.meet?.reportTime && "report time", away && !e.meet?.busReturn && "estimated return time"].filter(Boolean);
  if (missing.length) out.push(`No ${missing.join(" or ")}`);
  if (e.meet?.busDepart && e.startTime && timeToMinutes(e.meet.busDepart) > timeToMinutes(e.startTime)) {
    out.push(`The bus (${formatClock(e.meet.busDepart)}) leaves after the start (${formatClock(e.startTime)})`);
  }
  const own = [e.startTime, e.endTime, e.meet?.reportTime, e.meet?.busDepart, e.meet?.busReturn].filter((t): t is string => Boolean(t)).map(timeToMinutes);
  const odd = [...new Set(clockMentions(e.announcement).filter((c) => !c.minutes.some((m) => own.includes(m))).map((c) => c.text))];
  if (odd.length) out.push(`The announcement mentions ${odd.join(" and ")}, which isn't one of this meet's times`);
  if (!placeOf(e).address) out.push("No address");
  return out;
}
