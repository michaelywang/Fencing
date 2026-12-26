import { SeasonOverview } from "@/components/calendar/SeasonOverview";
import { SeasonManager } from "@/components/coach/SeasonManager";
import { FilterPills } from "@/components/hub/bits";
import { ThemeRollUp } from "@/components/plan/ThemeRollUp";
import { ThemeWeeks } from "@/components/plan/ThemeWeeks";
import { getCurriculum } from "@/server/services/curriculum";
import { hasWeaponWork, rollUp, themesByWeek, toExercises } from "@/lib/exercises";
import { listEvents } from "@/server/services/events";
import { listSeasons } from "@/server/services/library";
import { getPhasesInRange } from "@/server/services/public";
import { getSettings, listLocations } from "@/server/services/settings";
import { pageTrack } from "@/server/pageTrack";
import { PLAN_KINDS } from "@/lib/constants";
import { diffDays, todayInTimeZone, addDays, seasonWeeks } from "@/lib/dates";
import { toCard } from "@/lib/view";
import { WEAPONS, WEAPON_LABEL, parseWeaponFilter } from "@/lib/weapons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Season" };

/** Season planning for the selected track: its events and phases, plus the shared season settings. */
export default async function CoachSeasonPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ws = await pageTrack("/coach/season", sp);
  const [seasons, settings, locations] = await Promise.all([listSeasons({ trackId: ws?.track.id ?? null }), getSettings(), listLocations({ includeArchived: true })]);
  const today = todayInTimeZone(settings.timezone);
  const current = ws ? seasons.find((s) => s.id === ws.season.id) ?? null : null;
  const end = current ? (diffDays(current.startDate, current.endDate) > 390 ? addDays(current.startDate, 390) : current.endDate) : null;
  const events = current && ws && end ? await listEvents({ trackId: ws.track.id, from: current.startDate, to: end }) : [];
  const published = current ? await getPhasesInRange(current.startDate, current.endDate) : [];
  const t = ws ? `&track=${ws.track.id}` : "";
  const curriculum = await getCurriculum();
  const weeks = current ? seasonWeeks(current, events.filter((e) => PLAN_KINDS.includes(e.kind) && e.status !== "canceled").map((e) => e.date)) : [];
  // The weapon choice only matters when some exercises are for one weapon.
  const split = events.some((e) => hasWeaponWork(toExercises(e.blocks, curriculum)));
  const weapon = split ? parseWeaponFilter(sp.weapon) : "all";
  const roll = rollUp(events, curriculum, weapon);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Season{ws ? ` — ${ws.track.name}` : ""}</h1>
      <p className="text-sm text-slate-600">
        This overview shows the selected track, including drafts. Students see only what has been published.
      </p>
      {current ? (
        <SeasonOverview season={current} events={events.map((e) => toCard(e, locations, curriculum))} curriculum={curriculum} today={today} eventHref={(id) => `/coach/e/${id}?${t.slice(1)}`} weekHref={(d) => `/coach/week?d=${d}${t}`} />
      ) : null}
      {current && roll.count ? (
        <section className="space-y-3" aria-labelledby="by-theme">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2 pt-2">
            <div className="mr-auto">
              <h2 id="by-theme" className="text-lg font-bold text-slate-900">
                The season by theme
              </h2>
              <p className="text-sm text-slate-600">Sets for each theme, held and planned practices together. Exercises you marked as skipped don’t count.</p>
            </div>
            {split ? <FilterPills label="Count sets for" options={(["all", ...WEAPONS] as const).map((w) => ({ label: w === "all" ? "Everyone" : WEAPON_LABEL[w], href: `/coach/season?${t.slice(1)}${w === "all" ? "" : `&weapon=${w}`}`, active: w === weapon }))} /> : null}
          </div>
          <ThemeWeeks rows={themesByWeek(events, curriculum, weeks, weapon)} weeks={weeks} today={today} weekHref={(d) => `/coach/week?d=${d}${t}`} />
          <ThemeRollUp roll={roll} eventHref={(id) => `/coach/e/${id}?${t.slice(1)}`} />
        </section>
      ) : null}
      <h2 className="pt-2 text-lg font-bold text-slate-900">Seasons and {ws ? `${ws.track.name}'s ` : ""}breaks</h2>
      <SeasonManager
        seasons={seasons}
        trackId={ws?.track.id ?? null}
        trackName={ws?.track.name ?? null}
        trackSeasonId={ws?.season.id ?? null}
        publishedPhases={published.filter((p) => p.seasonId === current?.id).length}
      />
    </div>
  );
}
