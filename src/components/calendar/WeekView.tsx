import type { CSSProperties, ReactNode } from "react";
import { DayPlan } from "@/components/plan/PlanGlance";
import { cx } from "@/components/ui";
import type { Curriculum } from "@/lib/curriculum";
import { dayNumber, formatWeekdayShort, weekDates } from "@/lib/dates";
import { forWeapon, toExercises } from "@/lib/exercises";
import type { ViewEvent } from "@/lib/view";
import type { WeaponFilter } from "@/lib/weapons";
import { isBreakPhase, phaseClass, phaseOn, type PhaseLite } from "./phases";

export interface WeekViewProps {
  weekStart: string;
  today: string;
  events: ViewEvent[];
  phases: PhaseLite[];
  weapon: WeaponFilter;
  curriculum: Curriculum;
  renderEventHeader: (event: ViewEvent) => ReactNode;
  /** Wraps a practice's exercise list, e.g. in a button that opens the editor. */
  renderPlan?: (event: ViewEvent, plan: ReactNode) => ReactNode;
  dayActions?: (date: string, events: ViewEvent[]) => ReactNode;
}

/** The week side by side on wide screens and one day under the other on phones: each day's events, and the exercises of its practice by theme. */
export function WeekView({ weekStart, today, events, phases, weapon, curriculum, renderEventHeader, renderPlan, dayActions }: WeekViewProps) {
  // Only breaks/closures are shown (legacy focus phases were replaced by curriculum themes).
  const breaks = phases.filter(isBreakPhase);
  const dates = weekDates(weekStart).filter((d, i) => i < 5 || events.some((e) => e.date === d));
  return (
    <div className="lg:overflow-x-auto lg:pb-1">
      <ol className="grid items-stretch gap-3 lg:min-w-[56rem] lg:gap-2 lg:[grid-template-columns:repeat(var(--days),minmax(0,1fr))]" style={{ "--days": dates.length } as CSSProperties}>
        {dates.map((d) => {
          const list = events.filter((e) => e.date === d);
          const phase = phaseOn(breaks, d);
          return (
            <li key={d} className={cx("flex min-w-0 flex-col overflow-hidden rounded-lg border bg-white", d === today ? "border-gl-red" : "border-slate-200")} data-testid="week-day">
              <h3 className={cx("flex items-baseline gap-2 px-3 py-1.5 lg:px-2", d === today ? "bg-gl-red text-white" : "bg-gl-blue-soft text-gl-blue")}>
                <span className="text-sm font-bold">{formatWeekdayShort(d)}</span>
                <span className="font-display text-xl font-bold leading-none">{dayNumber(d)}</span>
                {d === today ? <span className="ml-auto text-sm font-bold">Today</span> : null}
              </h3>
              {phase ? <p className={cx("px-3 py-1 text-sm font-semibold lg:px-2", phaseClass(phase.color).soft, phaseClass(phase.color).text)}>{phase.name}</p> : null}
              <div className="flex-1 space-y-4 p-3 lg:p-2">
                {list.map((e) => {
                  const exercises = e.status === "canceled" ? [] : forWeapon(toExercises(e.blocks, curriculum), weapon).filter((x) => x.name);
                  const plan = exercises.length ? <DayPlan list={exercises} tags={weapon === "all"} /> : null;
                  return (
                    <div key={e.id} className="space-y-2">
                      {renderEventHeader(e)}
                      {plan && renderPlan ? renderPlan(e, plan) : plan}
                    </div>
                  );
                })}
                {list.length === 0 ? <p className="text-sm text-slate-600">No event</p> : null}
              </div>
              {dayActions ? <div className="px-3 pb-3 lg:px-2 lg:pb-2">{dayActions(d, list)}</div> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
