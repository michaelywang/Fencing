import { ExternalLink, RichText } from "@/components/RichText";
import { cx } from "@/components/ui";
import { formatClockRange, formatDateLong, formatTimestamp } from "@/lib/dates";
import { displayTitle } from "@/lib/practice";
import type { ViewEvent } from "@/lib/view";
import { EventSummary } from "./EventSummary";

/** Top of a practice: title, date, time and place on navy. */
export function PracticeHeader({ event, teamName, headingLevel = 1 }: { event: ViewEvent; teamName?: string; headingLevel?: 1 | 2 }) {
  const title = displayTitle(event);
  const where = event.location?.name || event.locationNote;
  const canceled = event.status === "canceled";
  const H = headingLevel === 1 ? "h1" : "h2";
  return (
    <header className="hub-stripe rounded-xl border-t-[6px] border-gl-red bg-gl-blue px-4 py-4 text-white shadow-md sm:px-6 sm:py-5" data-testid="practice-header">
      {teamName ? <p className="font-display text-base font-semibold uppercase tracking-wide text-blue-100">{teamName}</p> : null}
      <H className={cx("mt-0.5 font-display text-4xl font-bold leading-none tracking-tight sm:text-5xl", canceled && "line-through decoration-2")}>{title}</H>
      {event.theme && event.theme !== title ? <p className="mt-2 text-base text-blue-50">Focus: {event.theme}</p> : null}
      {canceled ? <p className="mt-3 inline-block rounded-md bg-white px-2.5 py-1 text-base font-bold text-red-800">Canceled{event.cancelReason ? `: ${event.cancelReason}` : ""}</p> : null}
      <p className="mt-3 text-base font-semibold sm:text-lg">
        {formatDateLong(event.date)}
        <span className="block sm:inline">
          <span aria-hidden className="mx-2 hidden sm:inline">
            ·
          </span>
          {formatClockRange(event.startTime, event.endTime)}
        </span>
      </p>
      {where ? (
        <p className="text-base text-blue-50">
          {where}
          {event.location?.address ? <span className="block text-sm">{event.location.address}</span> : null}
        </p>
      ) : null}
    </header>
  );
}

/** Change notice, "tentative" and the coach's message. Nothing at all when there are none. */
export function PracticeNotices({ event }: { event: ViewEvent }) {
  const notice = event.status === "canceled" ? null : event.notice;
  const tentative = event.confirmation === "tentative";
  if (!event.announcement && !notice && !tentative) return null;
  return (
    <div className="space-y-3">
      {tentative ? <p className="rounded-lg border border-dashed border-slate-400 bg-white px-4 py-3 text-base font-bold text-slate-900">Tentative: not confirmed yet</p> : null}
      {notice ? (
        <div role="status" className="rounded-lg border-2 border-amber-500 bg-amber-50 px-4 py-3 text-base font-semibold text-amber-950" data-testid="change-notice">
          {notice.text}
          <span className="ml-1 font-normal text-amber-900">(updated {formatTimestamp(notice.at, event.timezone ?? "America/New_York")})</span>
        </div>
      ) : null}
      {event.announcement ? (
        <div className="rounded-lg border border-l-[6px] border-slate-200 border-l-gl-red bg-white px-4 py-3 shadow-sm">
          <RichText text={event.announcement} className="space-y-2 text-base text-slate-900" />
        </div>
      ) : null}
    </div>
  );
}

/** What to bring and links stay in view; longer notes of older practices fold away. */
export function PracticeDetails({ event }: { event: ViewEvent }) {
  const long = event.objectives.length || event.levelNotes.beginner || event.levelNotes.experienced || (event.coachAssignments && Object.values(event.coachAssignments).some((c) => c.trim()));
  if (!long && !event.equipment.length && !event.links.length) return null;
  return (
    <section aria-label="About this practice" className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 text-base shadow-sm sm:p-4">
      {event.equipment.length ? (
        <p className="text-slate-800">
          <strong>Bring:</strong> {event.equipment.join(" · ")}
        </p>
      ) : null}
      {event.links.length ? (
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {event.links.map((l, i) => (
            <li key={i}>
              <ExternalLink href={l.url}>{l.label || l.url}</ExternalLink>
            </li>
          ))}
        </ul>
      ) : null}
      {long ? (
        <details className="no-print">
          <summary className="inline-flex min-h-11 items-center font-semibold text-gl-blue underline">More from the coaches</summary>
          <div className="mt-2 space-y-3">
            {event.objectives.length ? (
              <ul className="ml-5 list-disc text-slate-800">
                {event.objectives.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            ) : null}
            {(["beginner", "experienced"] as const).map((k) =>
              event.levelNotes[k] ? (
                <div key={k}>
                  <p className="font-bold text-slate-900">{k === "beginner" ? "Newer fencers" : "Experienced fencers"}</p>
                  <RichText text={event.levelNotes[k]} className="text-slate-800" />
                </div>
              ) : null,
            )}
            <EventSummary event={{ ...event, objectives: [], equipment: [], links: [], levelNotes: { beginner: "", experienced: "" }, location: event.location ? { ...event.location, address: "" } : null }} hideBasics part="details" />
          </div>
        </details>
      ) : null}
    </section>
  );
}
