import Link from "next/link";
import { Fragment } from "react";
import { CanceledBadge, EventTypeBadge, KIND_BORDER, TentativeBadge } from "@/components/badges";
import { ThemeBar } from "@/components/plan/ThemeBar";
import { cx } from "@/components/ui";
import { dayNumber, formatClock, formatClockRange, formatMonthDay, formatWeekdayShort } from "@/lib/dates";
import type { TeamResult } from "@/lib/hub/results";
import { isCompetition, placeOf, teamsLabel } from "@/lib/meets";
import { displayTitle, homeAwayLabel } from "@/lib/practice";
import type { ViewEvent } from "@/lib/view";
import { ResultChips } from "./ResultLines";

export function DateTile({ date, today, until }: { date: string; today: string; until?: string }) {
  return (
    <span className={cx("flex w-14 shrink-0 flex-col items-center justify-center self-stretch rounded-l-md px-1 py-2 text-center", date === today ? "bg-gl-red text-white" : "bg-gl-blue-soft text-gl-blue")}>
      <span className="text-xs font-bold">{date === today ? "Today" : formatWeekdayShort(date)}</span>
      <span className="font-display text-2xl font-bold leading-none">{dayNumber(date)}</span>
      <span className="text-xs font-semibold">{until ? `to ${formatMonthDay(until)}` : formatMonthDay(date).split(" ")[0]}</span>
    </span>
  );
}

/** One line of the schedule. Practices show their themes; meets show opponent, home or away, times and the result. */
export function ScheduleRow({ event, today, results, until }: { event: ViewEvent; today: string; results?: readonly TeamResult[]; until?: string }) {
  const canceled = event.status === "canceled";
  const meet = isCompetition(event);
  const title = displayTitle(event);
  const place = placeOf(event);
  const mix = canceled ? [] : (event.mix ?? []);
  const facts: string[] = [];
  if (meet) {
    if (event.startTime) facts.push(`Starts ${formatClock(event.startTime)}`);
    if (event.meet?.busDepart && event.meet.homeAway !== "home") facts.push(`Bus ${formatClock(event.meet.busDepart)}`);
    if (event.meet) facts.push(teamsLabel(event.meet.teams));
  } else if (event.startTime) facts.push(formatClockRange(event.startTime, event.endTime));
  if (place.name) facts.push(place.name);
  return (
    <Link href={`/e/${event.id}`} className={cx("flex rounded-md border border-l-4 border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md", KIND_BORDER[event.kind])} data-testid="schedule-row">
      <DateTile date={event.date} today={today} until={until} />
      <span className="block min-w-0 flex-1 space-y-1 px-3 py-2.5">
        <span className="flex flex-wrap items-center gap-1.5">
          <EventTypeBadge kind={event.kind} compact />
          {meet && event.meet?.homeAway ? <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold leading-none text-slate-800">{homeAwayLabel(event.meet.homeAway)}</span> : null}
          {canceled ? <CanceledBadge /> : null}
          {event.confirmation === "tentative" ? <TentativeBadge /> : null}
          {event.notice && !canceled && event.date >= today ? <span className="rounded bg-amber-200 px-1.5 py-0.5 text-xs font-bold leading-none text-amber-950">Updated</span> : null}
        </span>
        <span className={cx("block text-base font-bold leading-snug text-slate-900", canceled && "line-through")}>{title}</span>
        {facts.length ? <span className="block text-sm leading-snug text-slate-700">{facts.join(" · ")}</span> : null}
        {mix.length ? (
          <span className="block space-y-1 pt-0.5">
            <ThemeBar mix={mix} className="h-2 max-w-md" />
            <span aria-hidden className="block text-sm leading-snug text-slate-700">
              {mix.map((m, i) => (
                <Fragment key={m.theme.key}>
                  {i ? " · " : ""}
                  <span className="inline-block max-w-full">{m.theme.name}</span>
                </Fragment>
              ))}
            </span>
          </span>
        ) : null}
        {results?.length ? <ResultChips results={results} /> : null}
      </span>
    </Link>
  );
}

export interface RowGroup {
  event: ViewEvent;
  until?: string;
}

/** Joins days in a row with the same all-day "no practice" entry (winter recess) into one line. */
export function joinHolidays(list: readonly ViewEvent[], nextDay: (d: string) => string): RowGroup[] {
  const out: RowGroup[] = [];
  for (const e of list) {
    const last = out[out.length - 1];
    if (last && e.kind === "holiday" && last.event.kind === "holiday" && e.title === last.event.title && e.status === last.event.status && nextDay(last.until ?? last.event.date) === e.date) last.until = e.date;
    else out.push({ event: e });
  }
  return out;
}
