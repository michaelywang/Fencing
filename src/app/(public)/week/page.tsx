import Link from "next/link";
import { ScheduleTabs } from "@/components/hub/ScheduleTabs";
import { cookies } from "next/headers";
import { WeekView } from "@/components/calendar/WeekView";
import { ThemeTally } from "@/components/curriculum/ThemeTally";
import { getCurriculum } from "@/server/services/curriculum";
import { computeTallies } from "@/lib/curriculum";
import { PublicEventCard } from "@/components/public/PublicCards";
import { WeaponPreferencePicker } from "@/components/plan/WeaponFilter";
import { buttonClass } from "@/components/ui";
import { getPhasesInRange, getPublicEvents, getPublicMeta, publicSnapshot } from "@/server/services/public";
import { addDays, formatWeekRange, isISODate, startOfWeek, todayInTimeZone } from "@/lib/dates";
import { fromPublic } from "@/lib/view";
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
  const weapon = parseWeaponFilter((await cookies()).get(WEAPON_PREF_COOKIE)?.value);
  const tallies = computeTallies(events, await getCurriculum(), today);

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
      <WeaponPreferencePicker initial={weapon} />
      <WeekView
        weekStart={weekStart}
        today={today}
        events={events}
        phases={phases}
        weapon={weapon}
        renderEventHeader={(e) => <PublicEventCard event={e} weapon={weapon} />}
      />
      {events.length === 0 ? <p className="text-sm text-slate-600">Nothing has been published for this week yet.</p> : null}
      {tallies.all.practices > 0 ? <ThemeTally tallies={tallies} title="This week by theme" initialWeapon={weapon} /> : null}
    </div>
  );
}
