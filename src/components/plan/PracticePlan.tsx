"use client";

import { useMemo, useState } from "react";
import { useCurriculum } from "@/components/CurriculumContext";
import { countExercises, countSets, forWeapon, groupByTheme, hasWeaponWork, themeMix, toExercises, totalSets, type Exercise } from "@/lib/exercises";
import type { ViewEvent } from "@/lib/view";
import type { WeaponFilter } from "@/lib/weapons";
import { ExerciseTable } from "./ExerciseTable";
import { ThemeBar, ThemeKey, themeAnchor } from "./ThemeBar";
import { WeaponFilterControl, useWeaponPreference } from "./WeaponFilter";

interface Props {
  event: ViewEvent;
  initialWeapon?: WeaponFilter;
  /** Persist the weapon choice on this device (public pages). */
  rememberWeapon?: boolean;
  /** Coach views: show private notes and what was done or skipped. */
  coachView?: boolean;
}

const strip = (e: Exercise): Exercise => ({ ...e, done: undefined, privateNotes: undefined });

/**
 * The practice as students read it: a color bar with its themes, then each
 * theme with its exercises, sets and reps.
 */
export function PracticePlan({ event, initialWeapon = "all", rememberWeapon, coachView }: Props) {
  const { curriculum } = useCurriculum();
  const [prefWeapon, setPrefWeapon] = useWeaponPreference(initialWeapon, { refresh: Boolean(rememberWeapon) });
  const [localWeapon, setLocalWeapon] = useState<WeaponFilter>(initialWeapon);
  const all = useMemo(() => {
    const list = toExercises(event.blocks, curriculum).filter((e) => e.name);
    return coachView ? list : list.map(strip);
  }, [event.blocks, curriculum, coachView]);

  if (!all.length) {
    return (
      <p className="rounded-lg border border-slate-200 bg-white px-4 py-5 text-base text-slate-700">
        {event.status === "canceled" ? "No practice this day." : event.kind === "practice" || event.kind === "recovery" ? "The practice plan hasn't been posted yet." : "No practice plan for this event."}
      </p>
    );
  }

  const split = hasWeaponWork(all);
  const weapon = split ? (rememberWeapon ? prefWeapon : localWeapon) : "all";
  const list = forWeapon(all, weapon);
  const mix = themeMix(list);
  return (
    <div className="space-y-4" data-testid="practice-plan">
      {event.status === "canceled" ? <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-base font-semibold text-red-900">This practice is canceled. The plan below is kept for reference only.</p> : null}
      {split ? (
        <div className="no-print">
          <WeaponFilterControl value={weapon} onChange={rememberWeapon ? setPrefWeapon : setLocalWeapon} label={rememberWeapon ? "My weapon" : "Weapon"} />
        </div>
      ) : null}
      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white px-3 py-3 shadow-sm sm:px-4 print:shadow-none">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-xl font-bold uppercase leading-tight tracking-tight text-gl-blue">At a glance</h3>
          <p className="text-sm font-semibold text-slate-700">
            {countExercises(list.length)} · {countSets(totalSets(list))}
          </p>
        </div>
        <ThemeBar mix={mix} />
        <ThemeKey mix={mix} jump />
      </div>
      {groupByTheme(list).map((g) => (
        <ExerciseTable
          key={g.theme.key}
          id={themeAnchor(g.theme)}
          title={g.theme.name}
          color={g.theme.color}
          groups={g.subs.map((s) => ({ heading: s.category?.name ?? null, rows: weapon === "all" ? s.exercises : s.exercises.map((e) => ({ ...e, weapons: [] })) }))}
        />
      ))}
    </div>
  );
}
