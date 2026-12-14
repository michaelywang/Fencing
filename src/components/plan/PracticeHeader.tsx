import { displayTitle } from "@/lib/practice";
import { formatClockRange, formatDateLong, formatDuration, minutesBetween } from "@/lib/dates";
import { cx } from "@/components/ui";
import type { ViewEvent } from "@/lib/view";
import { EventSummary } from "./EventSummary";

/** Session-sheet header: team, practice title, date, time, length and place on navy. */
export function PracticeHeader({ event, teamName }: { event: ViewEvent; teamName: string }) {
  const title = displayTitle(event);
  const where = event.location?.name || event.locationNote;
  const minutes = event.startTime && event.endTime ? minutesBetween(event.startTime, event.endTime) : event.targetMinutes;
  const canceled = event.status === "canceled";
  const stats: Array<[string, string]> = [
    ["Date", formatDateLong(event.date)],
    ["Time", formatClockRange(event.startTime, event.endTime)],
    ["Length", minutes > 0 ? formatDuration(minutes) : "—"],
    ...(where ? ([["Where", where]] as Array<[string, string]>) : []),
  ];
  return (
    <header className="overflow-hidden rounded-2xl bg-gl-blue text-white shadow-sm" data-testid="practice-header">
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-100">{teamName}</p>
        <h1 className={cx("mt-1 text-2xl font-extrabold leading-tight sm:text-3xl", canceled && "line-through decoration-2")}>{title}</h1>
        {event.theme && event.theme !== title ? <p className="mt-1 text-base font-medium text-blue-100">{event.theme}</p> : null}
        {canceled ? (
          <p className="mt-2 inline-block rounded-md bg-white px-2 py-1 text-sm font-bold text-red-800">Canceled{event.cancelReason ? `: ${event.cancelReason}` : ""}</p>
        ) : null}
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:flex-wrap">
          {stats.map(([k, v]) => (
            <div key={k} className={cx("min-w-0", (k === "Date" || k === "Where") && "col-span-2 sm:col-span-1")}>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-blue-200">{k}</dt>
              <dd className="text-sm font-semibold break-words sm:text-base">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="h-1.5 bg-gl-red" aria-hidden />
    </header>
  );
}

/** Objectives, equipment, coaches and level notes — after the plan, so the plan comes first. */
export function PracticeDetails({ event }: { event: ViewEvent }) {
  const has =
    event.objectives.length || event.equipment.length || event.links.length || event.levelNotes.beginner || event.levelNotes.experienced || (event.coachAssignments && Object.values(event.coachAssignments).some((c) => c.trim())) || event.location?.address;
  if (!has) return null;
  return (
    <section aria-labelledby="about-heading" className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
      <h2 id="about-heading" className="mb-2 text-base font-bold text-slate-900">
        About this practice
      </h2>
      <EventSummary event={event} hideBasics part="details" />
    </section>
  );
}
