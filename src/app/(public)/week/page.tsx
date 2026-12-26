import Link from "next/link";
import { ScheduleTabs } from "@/components/hub/ScheduleTabs";
import { cookies } from "next/headers";
import { WeekView } from "@/components/calendar/WeekView";
import { SectionTitle } from "@/components/hub/bits";
import { ThemeRollUp } from "@/components/plan/ThemeRollUp";
import { getCurriculum } from "@/server/services/curriculum";
import { hasWeaponWork, rollUp, toExercises } from "@/lib/exercises";
import { PublicEventCard } from "@/components/public/PublicCards";
import { WeaponPreferencePicker } from "@/components/plan/WeaponFilter";
import { buttonClass } from "@/components/ui";
import { getPhasesInRange, getPublicEvents, getPublicMeta, publicSnapshot } from "@/server/services/public";
import { addDays, formatWeekRange, isISODate, startOfWeek, todayInTimeZone } from "@/lib/dates";
import { asCard, fromPublic } from "@/lib/view";
import { WEAPON_PREF_COOKIE, parseWeaponFilter } from "@/lib/weapons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Week" };

export default async function PublicWeekPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const { today, weekStart, events, phases } = await publicSnapshot(async (db) => {
    const meta = await getPublicMeta(db);
    const today = todayInTimeZone(meta.timezone);
    const weekStart = startOfWeek(d && isISODate(d) ? d : today);
    const weekEnd = addDays(weekStart, 6);
    return { meta, today, weekStart, weekEnd, events: (await getPublicEvents(weekStart, weekEnd, db)).map(fromPublic), phases: await getPhasesInRange(weekStart, weekEnd, db) };
  });
  const curriculum = await getCurriculum();
  // The weapon choice only matters in a week that has exercises for one weapon.
  const split = events.some((e) => hasWeaponWork(toExercises(e.blocks, curriculum)));
  const weapon = split ? parseWeaponFilter((await cookies()).get(WEAPON_PREF_COOKIE)?.value) : "all";
  const roll = rollUp(events, curriculum, weapon);

  return (
    <div className="space-y-3">
      <ScheduleTabs active="week" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold leading-none text-gl-blue">Week of {formatWeekRange(weekStart)}</h1>
        <nav className="flex gap-2" aria-label="Change week">
          <Link className={buttonClass("secondary", "sm")} href={`/week?d=${addDays(weekStart, -7)}`}>
            ‹ Previous
          </Link>
          <Link className={buttonClass("secondary", "sm")} href="/week">
            This week
          </Link>
          <Link className={buttonClass("secondary", "sm")} href={`/week?d=${addDays(weekStart, 7)}`}>
            Next ›
          </Link>
        </nav>
      </div>
      {split ? <WeaponPreferencePicker initial={weapon} /> : null}
      <WeekView weekStart={weekStart} today={today} events={events} phases={phases} weapon={weapon} curriculum={curriculum} renderEventHeader={(e) => <PublicEventCard event={asCard(e, curriculum)} />} />
      {events.length === 0 ? <p className="text-base text-slate-700">Nothing has been published for this week yet.</p> : null}
      {roll.count ? (
        <section aria-labelledby="week-themes" className="space-y-2 pt-3">
          <SectionTitle id="week-themes">This week by theme</SectionTitle>
          <ThemeRollUp roll={roll} eventHref={(id) => `/e/${id}`} />
        </section>
      ) : null}
    </div>
  );
}
