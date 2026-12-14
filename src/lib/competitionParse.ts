/**
 * Parsers for the athletic department's official schedule:
 *   1. the DigitalSports team schedule (cards with "Game Info" buttons), and
 *   2. the LeagueMinder "Event Details" page each Game Info button opens
 *      (date with year, start time, location, address, status, and the bus
 *      "Departure Time" under Transportation Arrangements).
 * Pure functions over HTML text (no DOM), so they run on the server and in tests.
 */
import type { SyncSourceEvent } from "./competitionTypes";

export interface ScheduleCard {
  eventId: string;
  schoolId: string;
  /** "at" (away) or "vs" (home) stamp on the card. */
  stamp: "at" | "vs" | null;
  /** Opponent shown on the card (e.g. "Morris Knolls High School", or "TBA NJ" for tournaments). */
  team: string;
  location: string;
  /** Header of a tournament group the card belongs to (e.g. "Fantastic Friday"). */
  header: string | null;
  /** "Dec 9" (no year on the card). */
  monthDay: string | null;
  time: string | null;
  rescheduledFrom: string | null;
}

export interface EventDetails {
  title: string;
  fields: Record<string, string>;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** Tag-free, entity-decoded, whitespace-collapsed text. `<br>` becomes "\n" when `keepBreaks`. */
export function htmlText(fragment: string, keepBreaks = false): string {
  let s = fragment.replace(/<br\s*\/?>/gi, keepBreaks ? "\n" : " ").replace(/<[^>]+>/g, " ");
  s = decodeEntities(s).replace(/ /g, " ");
  if (keepBreaks) return s.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
  return s.replace(/\s+/g, " ").trim();
}

/** "05:00 PM" / "6:30 PM EST" → "17:00" / "18:30"; null when missing or TBA. */
export function to24h(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.match(/(\d{1,2}):(\d{2})\s*([AaPp])\.?\s*[Mm]/);
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === "p") h += 12;
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "Tuesday, December 15, 2026" → "2026-12-15". */
export function parseLongDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  if (!m) return null;
  const month = MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3)));
  if (month < 0) return null;
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${String(Number(m[2])).padStart(2, "0")}`;
}

/** "Dec 9" + season start year → ISO date (Aug–Dec = start year, Jan–Jul = next year). */
export function monthDayToDate(monthDay: string | null, seasonStartYear: number): string | null {
  if (!monthDay) return null;
  const m = monthDay.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})/);
  if (!m) return null;
  const month = MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase()));
  if (month < 0) return null;
  const year = month >= 7 ? seasonStartYear : seasonStartYear + 1;
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Number(m[2])).padStart(2, "0")}`;
}

/** "(Rescheduled from 12-16-26)" → "2026-12-16". */
export function parseRescheduled(raw: string | null | undefined): string | null {
  const m = raw?.match(/(\d{1,2})-(\d{1,2})-(\d{2,4})/);
  if (!m) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return `${year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

/** The season (start year) selected on the schedule page, e.g. 2026 for "2026-2027". */
export function parseSelectedSeasonYear(html: string): number | null {
  const m = html.match(/<option[^>]*value=['"](\d{4})['"][^>]*\bselected\b[^>]*>\s*\d{4}-\d{4}/i) ?? html.match(/<option[^>]*\bselected\b[^>]*value=['"](\d{4})['"]/i);
  return m ? Number(m[1]) : null;
}

/** All competition cards on a DigitalSports team schedule (in page order). */
export function parseScheduleCards(html: string): ScheduleCard[] {
  const cardStart = /<div class="ds-card[^"]*" role="group"/g;
  const headerRe = /ds-tournament-container__header[^>]*>([\s\S]*?)<\/div>/g;
  const headers: Array<{ at: number; text: string }> = [];
  for (const m of html.matchAll(headerRe)) headers.push({ at: m.index ?? 0, text: htmlText(m[1]) });
  const starts = [...html.matchAll(cardStart)].map((m) => m.index ?? 0);
  const cards: ScheduleCard[] = [];
  starts.forEach((start, i) => {
    const end = i + 1 < starts.length ? starts[i + 1] : html.length;
    const c = html.slice(start, end);
    const eid = c.match(/details\.php\?eid=(\d+)(?:&|&amp;)sid=(\d*)/);
    if (!eid) return;
    const prevStart = i > 0 ? starts[i - 1] : -1;
    const header = headers.filter((h) => h.at > prevStart && h.at < start).pop()?.text || null;
    const stamp = c.match(/ds-stamp__text[^>]*>\s*([a-z]+)\s*</i)?.[1]?.toLowerCase();
    const team = c.match(/<strong class="theme-color[^"]*"[^>]*>([\s\S]*?)<\/strong>/);
    const loc = c.match(/fa-map-marker[^>]*><\/i>([\s\S]*?)<\/a>/);
    const date = c.match(/<strong>\s*([A-Z][a-z]{2,8}\.?\s+\d{1,2})\s*<span/);
    const time = c.match(/fa-clock-o[^>]*><\/i>\s*([0-9]{1,2}:[0-9]{2}\s*[AP]M|TBA|TBD)/i);
    const info = [...c.matchAll(/add-event-info[^>]*>([\s\S]*?)<\/span>/g)].map((m) => htmlText(m[1])).join(" ");
    cards.push({
      eventId: eid[1],
      schoolId: eid[2] ?? "",
      stamp: stamp === "at" || stamp === "vs" ? stamp : null,
      team: team ? htmlText(team[1]) : "",
      location: loc ? htmlText(loc[1]) : "",
      header,
      monthDay: date ? date[1].trim() : null,
      time: time ? time[1].toUpperCase() : null,
      rescheduledFrom: parseRescheduled(info),
    });
  });
  return cards;
}

/** LeagueMinder "Event Details" page → title + label/value pairs (labels without the trailing colon). */
export function parseEventDetails(html: string): EventDetails {
  const title = htmlText(html.match(/class="form-header[^"]*"[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? "");
  const fields: Record<string, string> = {};
  for (const m of html.matchAll(/<label[^>]*>([\s\S]*?)<\/label>\s*<div[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>/g)) {
    const label = htmlText(m[1]).replace(/\s*:\s*$/, "").trim();
    if (label && !(label in fields)) fields[label] = htmlText(m[2], true);
  }
  return { title, fields };
}

const STOP = new Set([
  "high", "school", "hs", "the", "at", "vs", "v", "of", "and", "academy", "prep", "preparatory", "regional", "varsity",
  "jv", "dual", "meet", "boys", "girls", "coed", "team", "fencing", "game", "a", "an", "st", "saint", "nj", "tba",
]);

/** Significant lowercase tokens for fuzzy matching ("St. Benedict's Prep" → ["benedict"]). */
export function nameTokens(s: string | null | undefined): string[] {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]s\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

export function teamsFrom(...texts: Array<string | null | undefined>): "both" | "boys" | "girls" {
  const t = texts.filter(Boolean).join(" ").toLowerCase();
  const boys = /\bboys?\b/.test(t);
  const girls = /\bgirls?\b/.test(t);
  if (boys && !girls) return "boys";
  if (girls && !boys) return "girls";
  return "both";
}

const TOURNAMENT = /tournament|invitational|championship|classic|\bstates?\b|sectional|\bopen\b|\bcup\b|individuals/i;

/**
 * Combines a schedule card with its Event Details page into one normalized
 * competition. `details` may be null when the details page could not be read
 * (then the card's date/time are used with the season's year).
 */
export function toSourceEvent(
  card: ScheduleCard,
  details: EventDetails | null,
  opts: { seasonStartYear: number; ourSchool: string; host: string },
): SyncSourceEvent | null {
  const f = details?.fields ?? {};
  const date = parseLongDate(f["Date"]) ?? monthDayToDate(card.monthDay, opts.seasonStartYear);
  if (!date) return null;
  const startTime = to24h(f["Start Time"]) ?? to24h(card.time);
  const ha = (f["Home/Away"] ?? "").toLowerCase();
  const homeAway = ha.startsWith("home") ? "home" : ha.startsWith("away") ? "away" : ha.startsWith("neutral") ? "neutral" : card.stamp === "vs" ? "home" : card.stamp === "at" ? "away" : null;
  const eventTitle = (f["Event Title"] ?? card.header ?? "").trim();
  // Opponent: the card's team, else the side of "A @ B" that is not us.
  let opponent = card.team;
  if (!opponent || /^tba\b/i.test(opponent)) {
    const sides = (f["Opponent(s)"] ?? "").split(/\s*@\s*|\n/).map((x) => x.trim()).filter(Boolean);
    const ours = nameTokens(opts.ourSchool);
    opponent = sides.find((x) => !/^tba\b/i.test(x) && !nameTokens(x).some((t) => ours.includes(t))) ?? "";
  }
  if (/^tba\b/i.test(opponent)) opponent = "";
  const locationName = (f["Location Name"] ?? card.location ?? "").trim();
  const addressLines = (f["Location Details"] ?? "")
    .split("\n")
    .map((l) => l.replace(/\bNA\b/g, "").replace(/^[\s,]+|[\s,]+$/g, "").trim())
    .filter((l) => l && /[A-Za-z0-9]/.test(l) && !/^NJ$/i.test(l));
  const address = addressLines.join(", ").replace(/,\s*(\d{5}(?:-\d{4})?)$/, " $1");
  const transport = f["Transportation Arrangements"] ?? "";
  const busDepart = to24h(transport.match(/depart[a-z]*\s*(?:time)?\s*:?\s*([0-9]{1,2}:[0-9]{2}\s*[AP]\.?\s*M)/i)?.[1]);
  const status = (f["Event Status"] ?? "Approved").trim() || "Approved";
  const canceled = /cancel|postpon/i.test(status);
  const kind = TOURNAMENT.test(eventTitle) || (!opponent && homeAway !== "home") ? "tournament" : "meet";
  const teams = teamsFrom(eventTitle, details?.title && !/coed/i.test(details.title) ? details.title : "");
  return {
    externalId: `ds:${card.eventId}`,
    eventId: card.eventId,
    schoolId: card.schoolId,
    date,
    startTime,
    homeAway: kind === "tournament" && homeAway === "away" && !opponent ? "away" : homeAway,
    opponent,
    eventTitle,
    kind,
    teams,
    locationName,
    address,
    busDepart,
    notes: (f["Notes"] ?? "").trim(),
    status,
    canceled,
    rescheduledFrom: card.rescheduledFrom && card.rescheduledFrom !== date ? card.rescheduledFrom : null,
    url: `https://${opts.host}/file/events/details.php?eid=${card.eventId}&sid=${card.schoolId}`,
  };
}

/**
 * Where to read a team's schedule list from, given the public team page URL
 * the coach pasted (e.g. https://wearegl.digitalsports.com/team/coed-fencing/?level_id=2&season_id=4&ds_menu=schedule).
 * Only https *.digitalsports.com hosts are accepted.
 */
export function scheduleSourceFromUrl(raw: string): { host: string; listUrl: string; pageUrl: string; teamSlug: string } | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !/(^|\.)digitalsports\.com$/i.test(u.hostname)) return null;
  const slug = u.pathname.match(/\/team\/([a-z0-9-]+)/i)?.[1];
  if (!slug) return null;
  const level = u.searchParams.get("level_id") ?? "";
  const season = u.searchParams.get("season_id") ?? "";
  const q = new URLSearchParams();
  if (level) q.set("level_id", level);
  if (season) q.set("season_id", season);
  q.set("team_slug", slug);
  return { host: u.hostname, listUrl: `https://${u.hostname}/pages/schedule/schedule_ajax.php?${q.toString()}`, pageUrl: u.toString(), teamSlug: slug };
}

export const detailsUrl = (eventId: string, schoolId: string) =>
  `https://leagueminder.digitalsports.com/lmpublic/ed1.asp?noclose=true&eid=${encodeURIComponent(eventId)}&schoolId=${encodeURIComponent(schoolId)}`;
