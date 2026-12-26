import Link from "next/link";
import { WeaponTag } from "@/components/badges";
import { formatDateMedium } from "@/lib/dates";
import { countExercises, doseText, type RollUp, type RolledCategory, type RolledExercise, type RolledTheme } from "@/lib/exercises";
import { ThemeSwatch } from "./ThemeBar";

const SHOWN = 8;

/**
 * What a set of practices worked on: themes ranked by number of exercises,
 * each opening to its subcategories and exercises. Every number is written
 * out, so the color and the length of a bar are never the only cue.
 */
export function ThemeRollUp({ roll, eventHref }: { roll: RollUp; eventHref: (id: string) => string }) {
  if (!roll.count) return null;
  const max = Math.max(...roll.themes.map((t) => t.count));
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm" data-testid="theme-roll-up">
      <p className="border-b border-slate-200 px-3 py-2.5 text-base text-slate-700 sm:px-4">
        <strong className="text-slate-900">{countExercises(roll.count)}</strong> in {roll.practices} {roll.practices === 1 ? "practice" : "practices"}
      </p>
      <ul className="divide-y divide-slate-200">
        {roll.themes.map((t) => (
          <ThemeRow key={t.theme.key} t={t} max={max} eventHref={eventHref} />
        ))}
      </ul>
    </div>
  );
}

function ThemeRow({ t, max, eventHref }: { t: RolledTheme; max: number; eventHref: (id: string) => string }) {
  return (
    <li>
      <details className="group">
        <summary className="grid min-h-12 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-3 gap-y-1.5 px-3 py-2.5 hover:bg-slate-50 sm:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)_auto_1rem] sm:px-4 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 items-center gap-2">
            <ThemeSwatch color={t.theme.color} />
            <span className="text-base font-bold leading-snug text-slate-900">{t.theme.name}</span>
            {t.theme.weapon !== "all" ? <WeaponTag weapon={t.theme.weapon} className="px-1.5 text-xs leading-5" /> : null}
          </span>
          <span aria-hidden className="col-span-3 row-start-2 h-2.5 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <span className="keep-color block h-full rounded-r" style={{ width: `${Math.max(2, (t.count / max) * 100)}%`, background: t.theme.color }} />
          </span>
          <span className="text-right text-base font-bold tabular-nums text-slate-900">
            {t.count}
            <span className="sr-only"> {t.count === 1 ? "exercise" : "exercises"}</span>
          </span>
          <span aria-hidden className="text-center text-slate-500 transition-transform group-open:rotate-90">
            ›
          </span>
        </summary>
        <div className="space-y-4 border-t border-slate-100 px-3 pb-4 pt-3 sm:px-4 sm:pl-9">
          {t.description ? <p className="max-w-2xl whitespace-pre-line text-base leading-snug text-slate-700">{t.description}</p> : null}
          {t.categories.map((c) => (
            <Category key={c.category?.id ?? "none"} c={c} color={t.theme.color} max={t.count} only={t.categories.length === 1} eventHref={eventHref} />
          ))}
        </div>
      </details>
    </li>
  );
}

function Category({ c, color, max, only, eventHref }: { c: RolledCategory; color: string; max: number; only: boolean; eventHref: (id: string) => string }) {
  const rest = c.exercises.slice(SHOWN);
  return (
    <div className="space-y-1.5">
      {c.category || !only ? (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(3rem,8rem)_auto] items-center gap-3 text-sm">
          <h4 className="font-bold text-slate-800">{c.category?.name ?? "Other exercises"}</h4>
          <span aria-hidden className="h-1.5">
            <span className="keep-color block h-full rounded-r" style={{ width: `${Math.max(4, (c.count / max) * 100)}%`, background: color }} />
          </span>
          <span className="font-semibold tabular-nums text-slate-700">
            {c.count}
            <span className="sr-only"> {c.count === 1 ? "exercise" : "exercises"}</span>
          </span>
        </div>
      ) : null}
      <ul className="space-y-2 sm:space-y-1.5">
        {c.exercises.slice(0, SHOWN).map((e) => (
          <Line key={e.name} e={e} eventHref={eventHref} />
        ))}
      </ul>
      {rest.length ? (
        <details>
          <summary className="inline-flex min-h-9 cursor-pointer items-center text-sm font-semibold text-gl-blue underline">{rest.length} more</summary>
          <ul className="mt-1 space-y-2 sm:space-y-1.5">
            {rest.map((e) => (
              <Line key={e.name} e={e} eventHref={eventHref} />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function Line({ e, eventHref }: { e: RolledExercise; eventHref: (id: string) => string }) {
  const dose = doseText(e);
  return (
    <li className="leading-snug sm:flex sm:items-baseline sm:justify-between sm:gap-4">
      <span className="block min-w-0 text-base text-slate-900">
        {e.name}
        {e.weapons.map((w) => (
          <WeaponTag key={w} weapon={w} className="ml-1.5 px-1.5 text-xs leading-5" />
        ))}
      </span>
      <span className="block text-sm text-slate-600 sm:shrink-0 sm:text-right">
        {dose ? <span className="tabular-nums">{dose} · </span> : null}
        {e.times > 1 ? `${e.times} practices, last ` : ""}
        <Link href={eventHref(e.lastId)} className="font-semibold text-gl-blue underline underline-offset-2">
          {formatDateMedium(e.lastDate)}
        </Link>
      </span>
    </li>
  );
}
