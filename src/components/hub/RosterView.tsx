import { cx } from "@/components/ui";
import { CLASS_YEAR_LABEL, initialsOf, type PublicFencer } from "@/lib/hub/roster";
import { TEAMS, TEAM_LABEL } from "@/lib/hub/results";
import { LANE_CLASSES, WEAPONS, WEAPON_LABEL, type Weapon } from "@/lib/weapons";

/** One fencer. The square tile holds the initials; it is the place for a photo if the team ever adds them. */
function FencerCard({ fencer, weapon }: { fencer: PublicFencer; weapon: Weapon }) {
  return (
    <li className="flex h-full min-h-18 items-center gap-3 overflow-hidden rounded-md border border-slate-200 bg-white pr-2 shadow-sm">
      <span aria-hidden className={cx("flex h-full min-h-18 w-16 shrink-0 items-center justify-center font-display text-2xl font-bold", LANE_CLASSES[weapon].solid)}>
        {initialsOf(fencer.name)}
      </span>
      <span className="min-w-0 py-2">
        <span className="block break-words text-base font-bold leading-tight text-slate-900">{fencer.name}</span>
        {fencer.year ? <span className="block text-sm text-slate-700">{CLASS_YEAR_LABEL[fencer.year]}</span> : null}
      </span>
    </li>
  );
}

/** Foil, épée and saber squads, each with Girls and Boys lists. Someone with two weapons is in both squads. */
export function RosterView({ fencers }: { fencers: readonly PublicFencer[] }) {
  const squads = WEAPONS.map((w) => ({ weapon: w, list: fencers.filter((f) => f.weapons.includes(w)) })).filter((s) => s.list.length);
  return (
    <div className="space-y-6">
      {squads.length > 1 ? (
        <nav aria-label="Squads">
          <ul className="flex flex-wrap gap-2">
            {squads.map(({ weapon }) => (
              <li key={weapon}>
                <a href={`#${weapon}`} className={cx("inline-flex min-h-11 items-center rounded-md px-5 font-display text-xl font-bold", LANE_CLASSES[weapon].solid)}>
                  {WEAPON_LABEL[weapon]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {squads.map(({ weapon, list }) => (
        <section key={weapon} id={weapon} aria-labelledby={`${weapon}-squad`} className={cx("overflow-hidden rounded-xl border", LANE_CLASSES[weapon].border, LANE_CLASSES[weapon].soft)}>
          <h2 id={`${weapon}-squad`} className={cx("px-4 py-3 font-display text-3xl font-bold uppercase leading-none tracking-tight", LANE_CLASSES[weapon].solid)}>
            {WEAPON_LABEL[weapon]}
          </h2>
          <div className="grid gap-5 p-3 sm:p-4 lg:grid-cols-2">
            {TEAMS.map((team) => {
              const members = list.filter((f) => f.team === team);
              if (!members.length) return null;
              return (
                <div key={team} className="space-y-2">
                  <h3 className={cx("font-display text-xl font-bold leading-tight", LANE_CLASSES[weapon].ink)}>{TEAM_LABEL[team]}</h3>
                  <ul className="grid auto-rows-fr gap-2 sm:grid-cols-2">
                    {members.map((f) => (
                      <FencerCard key={f.id} fencer={f} weapon={weapon} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
