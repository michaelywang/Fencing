"use client";

import { WEAPONS, WEAPON_LABEL, type Weapon } from "@/lib/weapons";
import { cx } from "@/components/ui";

/** Everyone, or some of the weapons. Empty = everyone. */
export function WhoPicker({ value, onChange, label = "Who does it" }: { value: readonly Weapon[]; onChange: (weapons: Weapon[]) => void; label?: string }) {
  const chip = (on: boolean) =>
    cx("touch-target h-8 rounded-full border px-3 text-sm font-semibold", on ? "border-gl-blue bg-gl-blue text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50");
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <button type="button" aria-pressed={value.length === 0} className={chip(value.length === 0)} onClick={() => onChange([])}>
        Everyone
      </button>
      {WEAPONS.map((w) => {
        const on = value.includes(w);
        return (
          <button key={w} type="button" aria-pressed={on} className={chip(on)} onClick={() => onChange(WEAPONS.filter((x) => (x === w ? !on : value.includes(x))))}>
            {WEAPON_LABEL[w]}
          </button>
        );
      })}
    </div>
  );
}
