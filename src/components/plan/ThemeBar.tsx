import { cx } from "@/components/ui";
import { countExercises, type MixPart, type ThemeRef } from "@/lib/exercises";
import { slugify } from "@/lib/curriculum";

/** Address of a theme's section on a practice page. Foil and saber may each have a theme with the same name. */
export const themeAnchor = (t: Pick<ThemeRef, "name" | "weapon">) => `theme-${slugify(t.weapon === "all" ? t.name : `${t.weapon} ${t.name}`)}`;

/** The practice at a glance: one color per theme, sized by how many exercises it has. */
export function ThemeBar({ mix, className }: { mix: readonly MixPart[]; className?: string }) {
  if (!mix.length) return null;
  return (
    <span role="img" aria-label={`Themes: ${mix.map((m) => `${m.theme.name}, ${countExercises(m.count)}`).join("; ")}`} className={cx("flex h-2.5 w-full gap-0.5", className)} data-testid="theme-bar">
      {mix.map((m) => (
        <span key={m.theme.key} title={`${m.theme.name}: ${countExercises(m.count)}`} className="keep-color min-w-1.5 first:rounded-l-full last:rounded-r-full" style={{ flexGrow: m.count, flexBasis: 0, background: m.theme.color }} />
      ))}
    </span>
  );
}

export function ThemeSwatch({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cx("keep-color inline-block h-3 w-3 shrink-0 rounded-[3px]", className)} style={{ background: color }} />;
}

/** Names and counts for the bar. With `jump`, each one goes to that theme's section on the page. */
export function ThemeKey({ mix, jump, className }: { mix: readonly MixPart[]; jump?: boolean; className?: string }) {
  if (!mix.length) return null;
  return (
    <ul className={cx("flex flex-wrap gap-x-4 gap-y-1 text-sm", className)} aria-label="Themes">
      {mix.map((m) => {
        const body = (
          <>
            <ThemeSwatch color={m.theme.color} />
            <span className="font-semibold text-slate-900">{m.theme.name}</span>
            <span className="tabular-nums text-slate-600">
              {m.count}
              <span className="sr-only"> {m.count === 1 ? "exercise" : "exercises"}</span>
            </span>
          </>
        );
        return (
          <li key={m.theme.key}>
            {jump ? (
              <a href={`#${themeAnchor(m.theme)}`} className="inline-flex min-h-8 items-center gap-1.5 rounded hover:underline">
                {body}
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
