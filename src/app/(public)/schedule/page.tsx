import { cookies } from "next/headers";
import { WeaponPreferencePicker } from "@/components/plan/WeaponFilter";
import { EmptyLine, FilterPills, PageTitle } from "@/components/hub/bits";
import { ScheduleRow, joinHolidays } from "@/components/hub/ScheduleRow";
import { ScheduleTabs } from "@/components/hub/ScheduleTabs";
import { PLAN_KINDS } from "@/lib/constants";
import { addDays, formatWeekRange, startOfWeek, todayInTimeZone } from "@/lib/dates";
import { isCompetition } from "@/lib/meets";
import { fromPublic, type ViewEvent } from "@/lib/view";
import { WEAPON_PREF_COOKIE, parseWeaponFilter } from "@/lib/weapons";
import { getPublicEvents, getPublicMeta, publicSnapshot } from "@/server/services/public";
import { getPublicResults } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Schedule" };

const SHOW = { all: "All", meets: "Meets", practices: "Practices", team: "Team events" } as const;
const TEAM = { both: "Both teams", girls: "Girls", boys: "Boys" } as const;
type Show = keyof typeof SHOW;
type TeamFilter = keyof typeof TEAM;

const matches = (e: ViewEvent, show: Show, team: TeamFilter) =>
  (show === "all" || (show === "meets" && isCompetition(e)) || (show === "practices" && PLAN_KINDS.includes(e.kind)) || (show === "team" && e.kind === "other")) &&
  (team === "both" || !e.meet?.teams || e.meet.teams === "both" || e.meet.teams === team);

export default async function SchedulePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const show: Show = typeof sp.show === "string" && sp.show in SHOW ? (sp.show as Show) : "all";
  const team: TeamFilter = typeof sp.team === "string" && sp.team in TEAM ? (sp.team as TeamFilter) : "both";
  const past = sp.past === "1";
  const { today, events, results } = await publicSnapshot(async (db) => {
    const meta = await getPublicMeta(db);
    const today = todayInTimeZone(meta.timezone);
    const events = past ? await getPublicEvents(addDays(today, -365), addDays(today, -1), db) : await getPublicEvents(today, addDays(today, 365), db);
    return { today, events: events.map(fromPublic), results: new Map((await getPublicResults(db)).map((r) => [r.id, r.results])) };
  });
  const weapon = parseWeaponFilter((await cookies()).get(WEAPON_PREF_COOKIE)?.value);

  const list = events.filter((e) => matches(e, show, team));
  const weeks = new Map<string, ViewEvent[]>();
  for (const e of list) weeks.set(startOfWeek(e.date), [...(weeks.get(startOfWeek(e.date)) ?? []), e]);
  const order = [...weeks.keys()].sort((a, b) => (past ? b.localeCompare(a) : a.localeCompare(b)));

  const href = (next: Partial<{ show: Show; team: TeamFilter; past: boolean }>) => {
    const v = { show, team, past, ...next };
    const q = new URLSearchParams();
    if (v.show !== "all") q.set("show", v.show);
    if (v.team !== "both") q.set("team", v.team);
    if (v.past) q.set("past", "1");
    return q.size ? `/schedule?${q}` : "/schedule";
  };

  return (
    <div className="space-y-4">
      <PageTitle title="Schedule" />
      <ScheduleTabs active="list" />
      <div className="flex flex-wrap gap-x-6 gap-y-2.5">
        <FilterPills label="When" options={[{ label: "Upcoming", href: href({ past: false }), active: !past }, { label: "Past", href: href({ past: true }), active: past }]} />
        <FilterPills label="Show" options={(Object.keys(SHOW) as Show[]).map((k) => ({ label: SHOW[k], href: href({ show: k }), active: k === show }))} />
        <FilterPills label="Team" options={(Object.keys(TEAM) as TeamFilter[]).map((k) => ({ label: TEAM[k], href: href({ team: k }), active: k === team }))} />
      </div>
      {show === "all" || show === "practices" ? <WeaponPreferencePicker initial={weapon} /> : null}
      {order.length === 0 ? <EmptyLine>{past ? "No past events match these filters." : "Nothing coming up matches these filters."}</EmptyLine> : null}
      {order.map((w) => {
        const rows = joinHolidays(weeks.get(w)!, (d) => addDays(d, 1));
        return (
          <section key={w} aria-labelledby={`w-${w}`} className="space-y-2">
            <h2 id={`w-${w}`} className="pt-1 font-display text-xl font-bold leading-tight text-slate-900">
              {w === startOfWeek(today) ? "This week" : w === startOfWeek(addDays(today, 7)) ? "Next week" : `Week of ${formatWeekRange(w)}`}
            </h2>
            <ol className="space-y-2">
              {(past ? [...rows].reverse() : rows).map(({ event, until }) => (
                <li key={event.id}>
                  <ScheduleRow event={event} today={today} weapon={weapon} results={results.get(event.id)} until={until} />
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
