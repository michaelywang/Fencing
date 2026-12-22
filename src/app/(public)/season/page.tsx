import Link from "next/link";
import { ScheduleTabs } from "@/components/hub/ScheduleTabs";
import { cookies } from "next/headers";
import { SeasonOverview } from "@/components/calendar/SeasonOverview";
import { SeasonProgress, ThemeHeatmap } from "@/components/curriculum/ThemeTally";
import { getPublicEvents, getPublicMeta, getPublicSeasons, publicSnapshot } from "@/server/services/public";
import { getCurriculum } from "@/server/services/curriculum";
import { addDays, startOfWeek, todayInTimeZone } from "@/lib/dates";
import { computeTallies, computeWeeklyMatrix } from "@/lib/curriculum";
import { fromPublic } from "@/lib/view";
import { WEAPON_PREF_COOKIE, parseWeaponFilter } from "@/lib/weapons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Season" };

export default async function PublicSeasonPage() {
  const { meta, seasons, events } = await publicSnapshot(async (db) => {
    const meta = await getPublicMeta(db);
    const seasons = await getPublicSeasons(db);
    const events: Awaited<ReturnType<typeof getPublicEvents>>[] = [];
    for (const s of seasons) events.push(await getPublicEvents(s.startDate, s.endDate, db));
    return { meta, seasons, events };
  });
  const curriculum = await getCurriculum();
  const today = todayInTimeZone(meta.timezone);
  const weapon = parseWeaponFilter((await cookies()).get(WEAPON_PREF_COOKIE)?.value);
  return (
    <div className="space-y-4">
      <ScheduleTabs active="season" />
      <h1 className="font-display text-3xl font-bold leading-none text-gl-blue">Season overview</h1>
      {seasons.length === 0 ? (
        <p className="text-sm text-slate-600">
          The season outline hasn&apos;t been posted yet. See the <Link href="/month" className="underline">month calendar</Link>.
        </p>
      ) : null}
      {seasons
        .map((s, i) => ({ s, list: events[i] }))
        .reverse()
        .map(({ s, list }) => {
          const weeks: string[] = [];
          for (let w = startOfWeek(s.startDate); w <= s.endDate; w = addDays(w, 7)) weeks.push(w);
          return (
            <div key={s.id} className="space-y-4">
              <SeasonOverview season={s} events={list.map(fromPublic)} today={today} eventHref={(id) => `/e/${id}`} weekHref={(d) => `/week?d=${d}`} />
              {list.length ? (
                <>
                  <SeasonProgress tallies={computeTallies(list, curriculum, today)} initialWeapon={weapon} />
                  <ThemeHeatmap matrix={computeWeeklyMatrix(list, curriculum, today, weeks, addDays)} today={today} initialWeapon={weapon} weekHrefPrefix="/week?d=" />
                </>
              ) : null}
            </div>
          );
        })}
    </div>
  );
}
