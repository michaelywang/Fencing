import { WeaponTag } from "@/components/badges";
import { cx } from "@/components/ui";
import { doseText, groupByTheme, themeMix, type Exercise } from "@/lib/exercises";
import { ThemeBar, ThemeSwatch } from "./ThemeBar";

const NAMES = 4;

/** A practice in a few lines: the color bar, then each theme with the names of its exercises. */
export function PlanGlance({ list, className }: { list: readonly Exercise[]; className?: string }) {
  if (!list.length) return null;
  return (
    <div className={cx("space-y-3", className)} data-testid="plan-glance">
      <ThemeBar mix={themeMix(list)} />
      <ul className="space-y-2">
        {groupByTheme(list).map((g) => {
          const names = g.subs.flatMap((s) => s.exercises.map((e) => e.name));
          return (
            <li key={g.theme.key} className="flex gap-2.5 text-base leading-snug text-slate-800">
              <ThemeSwatch color={g.theme.color} className="mt-1" />
              <span className="min-w-0">
                <strong className="text-slate-900">{g.theme.name}: </strong>
                {names.slice(0, NAMES).join(" · ")}
                {names.length > NAMES ? ` · ${names.length - NAMES} more` : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A practice as a short list for the week view: theme headings, exercise names, sets and reps. */
export function DayPlan({ list, tags = true }: { list: readonly Exercise[]; tags?: boolean }) {
  if (!list.length) return null;
  return (
    <span className="block space-y-2" data-testid="day-plan">
      {groupByTheme(list).map((g) => (
        <span key={g.theme.key} className="block border-l-4 pl-2" style={{ borderLeftColor: g.theme.color }}>
          <span className="block text-xs font-bold leading-5 text-slate-700">{g.theme.name}</span>
          {g.subs.flatMap((s) =>
            s.exercises.map((e) => {
              const dose = doseText(e);
              return (
                <span key={e.id} className={cx("block py-0.5 text-sm leading-snug text-slate-900", e.done === false && "text-slate-500 line-through")}>
                  {e.name} {dose ? <span className={cx("tabular-nums text-slate-600", dose.length <= 16 && "whitespace-nowrap")}>{dose}</span> : null}
                  {tags ? e.weapons.map((w) => <WeaponTag key={w} weapon={w} abbr className="ml-1" />) : null}
                </span>
              );
            }),
          )}
        </span>
      ))}
    </span>
  );
}
