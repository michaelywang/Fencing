import Link from "next/link";
import { cx } from "@/components/ui";
import { CanceledBadge, EventTypeBadge, TentativeBadge } from "@/components/badges";
import { ThemeBar, ThemeKey } from "@/components/plan/ThemeBar";
import { RichText } from "@/components/RichText";
import type { Curriculum } from "@/lib/curriculum";
import { addDays, diffDays, formatDateMedium, formatMonthDay, seasonWeeks } from "@/lib/dates";
import { combineMix } from "@/lib/exercises";
import { displayTitle } from "@/lib/practice";
import { COMPETITION_KINDS, PLAN_KINDS } from "@/lib/constants";
import type { ViewEvent } from "@/lib/view";
import { isBreakPhase, phaseClass, type PhaseLite } from "./phases";

interface SeasonLike {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  phases: PhaseLite[];
}

/**
 * Season at a glance: breaks, what each week's practices work on, and the list
 * of competitions. Events are cards (they carry their theme colors as `mix`).
 */
export function SeasonOverview({
  season,
  events,
  curriculum,
  today,
  eventHref,
  weekHref,
}: {
  season: SeasonLike;
  events: ViewEvent[];
  curriculum: Curriculum;
  today: string;
  eventHref: (id: string) => string;
  weekHref: (date: string) => string;
}) {
  const weeks = seasonWeeks(season, events.map((e) => e.date));
  const competitions = events.filter((e) => COMPETITION_KINDS.includes(e.kind));
  // Only breaks/closures are shown; curriculum themes replaced the old focus phases.
  const breaks = season.phases.filter(isBreakPhase);
  const mixOf = (list: ViewEvent[]) => combineMix(list.filter((e) => e.status !== "canceled").map((e) => e.mix ?? []), curriculum);
  const all = mixOf(events);
  const totalDays = Math.max(1, diffDays(season.startDate, season.endDate) + 1);

  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-3 sm:p-4" aria-labelledby={`season-${season.id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`season-${season.id}`} className="text-lg font-bold text-slate-900">
          {season.name}
        </h2>
        <p className="text-sm text-slate-600">
          {formatDateMedium(season.startDate)} – {formatDateMedium(season.endDate)}
        </p>
      </div>

      {/* Breaks band */}
      {breaks.length ? (
        <div>
          <div className="relative flex h-8 overflow-hidden rounded-md bg-slate-100" aria-hidden>
            {breaks.map((p) => {
              const left = (Math.max(0, diffDays(season.startDate, p.startDate)) / totalDays) * 100;
              const width = ((diffDays(p.startDate, p.endDate) + 1) / totalDays) * 100;
              return (
                <div
                  key={p.id}
                  className={cx("absolute inset-y-0 flex items-center overflow-hidden px-2 text-xs font-semibold text-white", phaseClass(p.color).bar)}
                  style={{ left: `${left}%`, width: `${Math.min(100 - left, width)}%` }}
                >
                  <span className="truncate">{p.name}</span>
                </div>
              );
            })}
            {today >= season.startDate && today <= season.endDate ? (
              <div className="absolute inset-y-0 w-0.5 bg-gl-red" style={{ left: `${(diffDays(season.startDate, today) / totalDays) * 100}%` }} title="Today" />
            ) : null}
          </div>
          <ol className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Breaks and closures">
            {breaks.map((p) => (
              <li key={p.id} className={cx("rounded-md border-l-4 px-3 py-2", phaseClass(p.color).soft)} style={{ borderLeftColor: "currentColor" }}>
                <p className={cx("text-sm font-bold", phaseClass(p.color).text)}>
                  {p.name}
                  {today >= p.startDate && today <= p.endDate ? <span className="ml-2 rounded bg-gl-red px-1.5 text-[10px] text-white">Now</span> : null}
                </p>
                <p className="text-xs text-slate-600">
                  {formatMonthDay(p.startDate)} – {formatMonthDay(p.endDate)}
                </p>
                <RichText text={p.focus} className="mt-1 text-sm text-slate-800" />
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {/* Week strip */}
      <div className="space-y-2">
        <h3 className="text-base font-bold text-slate-900">Week by week</h3>
        <ThemeKey mix={all} />
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {weeks.map((w) => {
            const inWeek = events.filter((e) => e.date >= w && e.date <= addDays(w, 6) && e.status !== "canceled");
            const practices = inWeek.filter((e) => PLAN_KINDS.includes(e.kind)).length;
            const comps = inWeek.filter((e) => COMPETITION_KINDS.includes(e.kind)).length;
            const phase = breaks.find((p) => p.startDate <= addDays(w, 3) && p.endDate >= addDays(w, 3));
            const current = today >= w && today <= addDays(w, 6);
            return (
              <Link
                key={w}
                href={weekHref(w)}
                className={cx("flex w-24 shrink-0 flex-col gap-1 rounded-md border px-2 py-1.5 text-center text-xs hover:border-gl-blue", current ? "border-gl-red ring-1 ring-gl-red" : "border-slate-200", phase ? phaseClass(phase.color).soft : "bg-white")}
                aria-label={`Week of ${formatMonthDay(w)}: ${practices} ${practices === 1 ? "practice" : "practices"}${comps ? `, ${comps} ${comps === 1 ? "competition" : "competitions"}` : ""}`}
              >
                <span className="text-sm font-bold text-slate-900">{formatMonthDay(w)}</span>
                <span className="text-slate-700">
                  {practices} {practices === 1 ? "practice" : "practices"}
                </span>
                <span aria-hidden className="block h-2">
                  <ThemeBar mix={mixOf(inWeek)} className="h-2" />
                </span>
                <span className="font-bold text-gl-red">{comps ? `★ ${comps}` : "\u00a0"}</span>
              </Link>
            );
          })}
        </div>
        <p className="text-sm text-slate-600">{all.length ? "Colors show what each week works on. " : ""}★ marks meets and tournaments.</p>
      </div>

      {/* Competitions */}
      <div>
        <h3 className="mb-1 text-sm font-semibold text-slate-800">Competitions</h3>
        {competitions.length === 0 ? (
          <p className="text-sm text-slate-600">No meets or tournaments posted yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
            {competitions.map((e) => (
              <li key={e.id}>
                <Link href={eventHref(e.id)} className="flex flex-wrap items-center gap-2 px-3 py-2 hover:bg-slate-50">
                  <span className="w-24 shrink-0 text-sm font-semibold text-slate-700">{formatDateMedium(e.date)}</span>
                  <EventTypeBadge kind={e.kind} compact />
                  {e.status === "canceled" ? <CanceledBadge /> : null}
                  {e.confirmation === "tentative" ? <TentativeBadge /> : null}
                  <span className={cx("text-sm font-medium text-slate-900", e.status === "canceled" && "line-through")}>{displayTitle(e)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
