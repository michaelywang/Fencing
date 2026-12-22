/** Team posts: vocabulary, validation and the date rules that decide where a post shows (pure functions). */
import { z } from "zod";
import { addDays, addMinutesToTime, formatDateMedium, todayInTimeZone, zonedTimeToUtc, type ISODate } from "../dates";
import { clockTime, isoDate, line, rich } from "../schemas";
import { plainExcerpt } from "../text";
import { hubLinkSchema, hubUrl, type HubLink } from "./links";

export const POST_FROM = ["coaches", "captains", "athletics", "parents"] as const;
export type PostFrom = (typeof POST_FROM)[number];
export const POST_FROM_LABEL: Record<PostFrom, string> = {
  coaches: "Coaches",
  captains: "Captains & managers",
  athletics: "GL Athletics",
  parents: "Parents Committee",
};

export const POST_SECTIONS = ["news", "life"] as const;
export type PostSection = (typeof POST_SECTIONS)[number];
export const POST_SECTION_LABEL: Record<PostSection, string> = { news: "Team news", life: "Team Life" };

export const POST_STATUSES = ["draft", "published", "hidden"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export const POST_STATUS_LABEL: Record<PostStatus, string> = { draft: "Draft", published: "Published", hidden: "Hidden" };

export const RESPONSE_KINDS = ["rsvp", "volunteer", "vote", "suggest", "order", "ask", "form"] as const;
export type ResponseKind = (typeof RESPONSE_KINDS)[number];
export const RESPONSE_LABEL: Record<ResponseKind, string> = {
  rsvp: "RSVP",
  volunteer: "Volunteer",
  vote: "Vote",
  suggest: "Suggest",
  order: "Order",
  ask: "Ask",
  form: "Fill out form",
};

export const DEFAULT_HOME_DAYS = 14;

export interface PostResponse {
  kind: ResponseKind;
  url: string;
  respondBy: ISODate;
}

export const postInputSchema = z.object({
  title: line(140).refine((s) => s.trim().length > 0, "Give the post a title").transform((s) => s.trim()),
  message: rich(8000).refine((s) => s.trim().length > 0, "Write a message"),
  from: z.enum(POST_FROM),
  section: z.enum(POST_SECTIONS).default("news"),
  /** Permanent public id of the linked event (/e/<id>). */
  eventId: z.uuid().nullable().default(null),
  links: z.array(hubLinkSchema).max(4, "Up to four link buttons").default([]),
  response: z
    .object({ kind: z.enum(RESPONSE_KINDS), url: hubUrl, respondBy: isoDate })
    .nullable()
    .default(null),
  outcome: rich(2000).default("").transform((s) => s.trim()),
  /** Local (team time zone) end of the urgent banner. */
  urgentUntil: z.object({ date: isoDate, time: clockTime }).nullable().default(null),
  /** null = automatic: the linked event's date, or 14 days after publishing. */
  homeUntil: isoDate.nullable().default(null),
});
export type PostInput = z.output<typeof postInputSchema>;

/**
 * Last day a post shows on Home. Without an explicit date: the linked event's
 * CURRENT date (so a moved event moves it too) or 14 days after publishing,
 * and never before an open respond-by date.
 */
export function homeUntilDate(p: { homeUntil: ISODate | null; publishedOn: ISODate; eventDate?: ISODate | null; respondBy?: ISODate | null }): ISODate {
  if (p.homeUntil) return p.homeUntil;
  const base = p.eventDate && p.eventDate >= p.publishedOn ? p.eventDate : addDays(p.publishedOn, DEFAULT_HOME_DAYS);
  return p.respondBy && p.respondBy > base ? p.respondBy : base;
}

/** Fields the date rules need; `homeUntil` is already resolved here. */
export interface PostTiming {
  homeUntil: ISODate;
  response: PostResponse | null;
  outcome: string;
  urgentUntil: string | null;
}

export const isOnHome = (p: PostTiming, today: ISODate): boolean => today <= p.homeUntil;
export const isResponseOpen = (p: PostTiming, today: ISODate): boolean => Boolean(p.response && !p.outcome && p.response.respondBy >= today);
export const needsResponse = (p: PostTiming, today: ISODate): boolean => isResponseOpen(p, today) && isOnHome(p, today);
export const isUrgentNow = (p: Pick<PostTiming, "urgentUntil">, now: Date): boolean => Boolean(p.urgentUntil && now.getTime() < Date.parse(p.urgentUntil));

/** The absolute end of an urgent banner typed as local date + time ("23:59" means the end of that day). */
export function urgentEnd(v: { date: ISODate; time: string } | null, timeZone: string): Date | null {
  if (!v) return null;
  return v.time === "23:59" ? zonedTimeToUtc(addDays(v.date, 1), "00:00", timeZone) : zonedTimeToUtc(v.date, v.time, timeZone);
}

/** Reverse of `urgentEnd` for the edit form. */
export function urgentLocal(iso: string | null, timeZone: string): { date: ISODate; time: string } | null {
  if (!iso) return null;
  const at = new Date(iso);
  const date = todayInTimeZone(timeZone, at);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  return time === "00:00" ? { date: addDays(date, -1), time: addMinutesToTime(time, -1) } : { date, time };
}

/** First one or two sentences of a message, without formatting marks. */
export function summarize(message: string, sentences = 2, max = 260): string {
  const plain = plainExcerpt(message, 2000);
  // A sentence ends at . ! or ? followed by a space and a capital or digit ("5 p.m. at" stays together).
  const parts = plain.match(/.+?(?:[.!?…]+(?=\s+[A-ZÀ-Þ0-9“"])|$)\s*/g) ?? [plain];
  return plainExcerpt(parts.slice(0, sentences).join(""), max);
}

/** Ready to paste into Google Classroom or an email: title, a short summary and the link. */
export function copyMessage(p: { title: string; message: string; response: PostResponse | null; outcome: string }, url: string, today: ISODate): string {
  const open = p.response && !p.outcome && p.response.respondBy >= today ? p.response : null;
  const summary = summarize(p.message, open ? 1 : 2);
  const ask = open ? ` Please respond by ${formatDateMedium(open.respondBy)}.` : "";
  return `${p.title}\n\n${summary}${ask}\n\n${url}`;
}

export interface PublicPost {
  id: string;
  title: string;
  message: string;
  from: PostFrom;
  section: PostSection;
  links: HubLink[];
  response: PostResponse | null;
  outcome: string;
  urgentUntil: string | null;
  homeUntil: ISODate;
  publishedAt: string;
  /** Set once a published post has been edited. */
  updatedAt: string | null;
  /** Present only while the linked event is itself published. */
  event: { id: string; title: string; date: ISODate } | null;
}
