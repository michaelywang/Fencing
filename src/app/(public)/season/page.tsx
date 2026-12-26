import Link from "next/link";
import { ScheduleTabs } from "@/components/hub/ScheduleTabs";
import { SeasonOverview } from "@/components/calendar/SeasonOverview";
import { SectionTitle } from "@/components/hub/bits";
import { ThemeRollUp } from "@/components/plan/ThemeRollUp";
import { getPublicEvents, getPublicMeta, getPublicSeasons, publicSnapshot } from "@/server/services/public";
import { getCurriculum } from "@/server/services/curriculum";
import { todayInTimeZone } from "@/lib/dates";
import { rollUp } from "@/lib/exercises";
import { asCard, fromPublic } from "@/lib/view";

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
          const views = list.map(fromPublic);
          const roll = rollUp(views, curriculum);
          return (
            <div key={s.id} className="space-y-4">
              <SeasonOverview season={s} events={views.map((e) => asCard(e, curriculum))} curriculum={curriculum} today={today} eventHref={(id) => `/e/${id}`} weekHref={(d) => `/week?d=${d}`} />
              {roll.count ? (
                <section aria-labelledby={`themes-${s.id}`} className="space-y-2">
                  <SectionTitle id={`themes-${s.id}`}>The season by theme</SectionTitle>
                  <ThemeRollUp roll={roll} eventHref={(id) => `/e/${id}`} />
                </section>
              ) : null}
            </div>
          );
        })}
    </div>
  );
}
