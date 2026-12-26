import Link from "next/link";
import { cookies } from "next/headers";
import { EmptyLine, FilterPills, PageTitle, SectionTitle, textLinkClass } from "@/components/hub/bits";
import { NextUp } from "@/components/hub/NextUp";
import { ScheduleRow } from "@/components/hub/ScheduleRow";
import { ThemeRollUp } from "@/components/plan/ThemeRollUp";
import { WeaponPreferencePicker } from "@/components/plan/WeaponFilter";
import { PLAN_KINDS } from "@/lib/constants";
import { addDays, diffDays, nowTimeInTimeZone, startOfWeek, todayInTimeZone } from "@/lib/dates";
import { hasWeaponWork, rollUp, toExercises } from "@/lib/exercises";
import { asCard, fromPublic } from "@/lib/view";
import { WEAPON_PREF_COOKIE, parseWeaponFilter } from "@/lib/weapons";
import { getCurriculum } from "@/server/services/curriculum";
import { getPublicEvents, getPublicMeta, getPublicSeasons, publicSnapshot } from "@/server/services/public";

export const dynamic = "force-dynamic";
export const metadata = { title: "Practices" };

const WHEN = { season: "Season so far", month: "This month", week: "This week" } as const;
type When = keyof typeof WHEN;

const COMING = 4;
const EARLIER = 6;

/** What the team works on: the next practice, everything rolled up by theme, and the practices so far. */
export default async function PracticesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { when: asked } = await searchParams;
  const when: When = typeof asked === "string" && asked in WHEN ? (asked as When) : "season";
  const now = new Date();
  const { meta, today, start, events, curriculum } = await publicSnapshot(async (db) => {
    const meta = await getPublicMeta(db);
    const today = todayInTimeZone(meta.timezone, now);
    const season = (await getPublicSeasons(db)).filter((s) => s.startDate <= today).at(-1);
    const start = season && diffDays(season.startDate, today) <= 365 ? season.startDate : addDays(today, -365);
    const events = (await getPublicEvents(start < `${today.slice(0, 7)}-01` ? start : `${today.slice(0, 7)}-01`, addDays(today, 34), db)).filter((e) => PLAN_KINDS.includes(e.kind));
    return { meta, today, start, events: events.map(fromPublic), curriculum: await getCurriculum(db) };
  });
  const time = nowTimeInTimeZone(meta.timezone, now);
  const isOver = (e: (typeof events)[number]) => e.date < today || (e.date === today && e.endTime !== null && e.endTime <= time);

  const ahead = events.filter((e) => !isOver(e));
  const next = ahead.find((e) => e.status !== "canceled") ?? null;
  const coming = ahead.filter((e) => e.id !== next?.id && e.date <= addDays(today, 13)).slice(0, COMING);
  const earlier = events.filter((e) => isOver(e) && e.date >= start && e.blocks.length > 0).reverse();

  const week = startOfWeek(today);
  const period = events.filter((e) => (when === "week" ? e.date >= week && e.date <= addDays(week, 6) : when === "month" ? e.date.startsWith(today.slice(0, 7)) : e.date >= start && e.date <= today));
  // The weapon choice only matters when some exercises are for one weapon.
  const split = period.some((e) => hasWeaponWork(toExercises(e.blocks, curriculum)));
  const weapon = split ? parseWeaponFilter((await cookies()).get(WEAPON_PREF_COOKIE)?.value) : "all";
  const roll = rollUp(period, curriculum, weapon);

  return (
    <div className="space-y-6">
      <PageTitle title="Practices">What we work on, by theme. Open a practice for its exercises, sets and reps.</PageTitle>

      {next || coming.length ? (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          {next ? <NextUp event={next} today={today} plan={toExercises(next.blocks, curriculum).filter((e) => e.name)} /> : null}
          {coming.length ? (
            <section aria-labelledby="coming-heading" className="space-y-2">
              <SectionTitle id="coming-heading" action={<Link href="/schedule?show=practices" className={textLinkClass}>All practices</Link>}>
                Coming up
              </SectionTitle>
              <ol className="space-y-2">
                {coming.map((e) => (
                  <li key={e.id}>
                    <ScheduleRow event={asCard(e, curriculum)} today={today} />
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <section aria-labelledby="themes-heading" className="space-y-3">
          <SectionTitle id="themes-heading">By theme</SectionTitle>
          <FilterPills label="Which practices" options={(Object.keys(WHEN) as When[]).map((k) => ({ label: WHEN[k], href: k === "season" ? "/practices" : `/practices?when=${k}`, active: k === when }))} />
          {split ? <WeaponPreferencePicker initial={weapon} /> : null}
          {roll.count ? <ThemeRollUp roll={roll} eventHref={(id) => `/e/${id}`} /> : <EmptyLine>No practice plans posted for this period yet.</EmptyLine>}
        </section>

        {earlier.length ? (
          <section aria-labelledby="earlier-heading" className="space-y-2">
            <SectionTitle id="earlier-heading" action={earlier.length > EARLIER ? <Link href="/schedule?show=practices&past=1" className={textLinkClass}>All {earlier.length}</Link> : undefined}>
              Earlier practices
            </SectionTitle>
            <ol className="space-y-2">
              {earlier.slice(0, EARLIER).map((e) => (
                <li key={e.id}>
                  <ScheduleRow event={asCard(e, curriculum)} today={today} />
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </div>
  );
}
