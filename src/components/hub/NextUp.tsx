import Link from "next/link";
import { ExternalLink } from "@/components/RichText";
import { PlanGlance } from "@/components/plan/PlanGlance";
import { addDays, formatClockRange, formatDateMedium } from "@/lib/dates";
import type { Exercise } from "@/lib/exercises";
import { isCompetition, mapUrl, placeOf, teamsLabel } from "@/lib/meets";
import { displayTitle } from "@/lib/practice";
import type { ViewEvent } from "@/lib/view";
import { hubButtonClass } from "./bits";
import { MeetTimes } from "./MeetTimes";

/** "Today", "Tomorrow" or the date. */
export const relativeDay = (date: string, today: string) => (date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : formatDateMedium(date));

/** The top of Home: the next event with the facts families need, and what a practice will work on. */
export function NextUp({ event, today, plan = [] }: { event: ViewEvent; today: string; plan?: readonly Exercise[] }) {
  const meet = isCompetition(event);
  const place = placeOf(event);
  const map = mapUrl(place);
  const title = displayTitle(event);
  return (
    <section aria-labelledby="next-heading" className="on-dark hub-stripe space-y-4 rounded-xl border-t-[6px] border-gl-red bg-gl-blue p-4 text-white shadow-md sm:p-6" data-testid="next-up">
      <div>
        <h2 id="next-heading" className="font-display text-lg font-bold uppercase tracking-wide">
          Next up · {relativeDay(event.date, today)}
        </h2>
        <p className="mt-1 font-display text-4xl font-bold leading-none tracking-tight sm:text-5xl">{title}</p>
        {event.kind === "practice" && event.theme && event.theme !== title ? <p className="mt-2 text-base text-blue-50">Focus: {event.theme}</p> : null}
        {event.confirmation === "tentative" ? <p className="mt-2 text-base font-bold">Tentative: not confirmed yet</p> : null}
      </div>
      {meet ? <MeetTimes event={event} /> : <p className="font-display text-3xl font-bold leading-none sm:text-4xl">{formatClockRange(event.startTime, event.endTime)}</p>}
      {place.name || place.address || event.meet ? (
        <div className="space-y-1 text-base">
          {place.name ? <p className="font-bold">{place.name}</p> : null}
          {place.address ? <p className="text-blue-50">{place.address}</p> : null}
          {event.meet ? <p className="text-blue-50">Fencing: {teamsLabel(event.meet.teams)}</p> : null}
        </div>
      ) : null}
      {plan.length ? (
        <div className="rounded-lg bg-white p-3 text-slate-900 sm:p-4">
          <PlanGlance list={plan} />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link href={`/e/${event.id}`} className={hubButtonClass("onDark")}>
          {meet ? "Meet page" : plan.length ? "Sets and reps" : "Details"}
        </Link>
        {map ? (
          <ExternalLink href={map} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border-2 border-white px-4 py-2 text-sm font-bold text-white hover:bg-white/10">
            Map <span aria-hidden>↗</span>
          </ExternalLink>
        ) : null}
      </div>
    </section>
  );
}
