"use client";

import { useId } from "react";
import { useCurriculum } from "@/components/CurriculumContext";
import { THEME_WEAPON_LABEL, suggestTheme, type ThemeWeapon } from "@/lib/curriculum";
import type { Weapon } from "@/lib/weapons";
import { cx, inputClass } from "@/components/ui";

/**
 * Theme + category picker for a drill. Shows the all-weapons themes and the
 * themes of the weapon(s) the drill is for, grouped by weapon.
 */
export function ThemePicker({
  lanes,
  themeId,
  categoryId,
  onChange,
  suggestFrom,
  compact,
}: {
  lanes: readonly Weapon[] | "shared";
  themeId: string | null;
  categoryId: string | null;
  onChange: (v: { themeId: string | null; categoryId: string | null }) => void;
  /** Offer a one-click suggestion from the drill's text. */
  suggestFrom?: { scope: "shared" | "weapon"; weapons: readonly Weapon[]; title: string; category?: string; summary?: string; steps?: readonly string[]; cues?: readonly string[] };
  compact?: boolean;
}) {
  const { curriculum, idx } = useCurriculum();
  const id = useId();
  const options = idx.themesFor(lanes);
  const current = idx.theme(themeId);
  // keep a theme that no longer fits (archived or other weapon) visible so it is not silently dropped
  const list = current && !options.some((t) => t.id === current.id) ? [current, ...options] : options;
  const groups = new Map<ThemeWeapon, typeof list>();
  for (const t of list) groups.set(t.weapon, [...(groups.get(t.weapon) ?? []), t]);
  const cats = current ? current.categories.filter((c) => !c.archived || c.id === categoryId) : [];
  const suggestion = !themeId && suggestFrom ? suggestTheme(suggestFrom, curriculum) : null;
  const sTheme = suggestion ? idx.theme(suggestion.themeId) : null;
  const sCat = suggestion ? idx.category(suggestion.categoryId) : null;

  return (
    <div className={cx("grid gap-2", compact ? "grid-cols-2" : "sm:grid-cols-2")}>
      <label className="block min-w-0" htmlFor={`${id}-t`}>
        <span className="mb-0.5 flex items-center gap-1 text-xs font-semibold text-slate-700">
          {current ? <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: current.color }} aria-hidden /> : null}
          Theme
        </span>
        <select
          id={`${id}-t`}
          className={cx(inputClass, "text-sm")}
          value={themeId ?? ""}
          onChange={(e) => onChange({ themeId: e.target.value || null, categoryId: null })}
          style={current ? { borderLeft: `6px solid ${current.color}` } : undefined}
        >
          <option value="">— Not filed under a theme —</option>
          {[...groups.entries()].map(([w, ts]) => (
            <optgroup key={w} label={THEME_WEAPON_LABEL[w]}>
              {ts.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.archived ? " (archived)" : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="block min-w-0" htmlFor={`${id}-c`}>
        <span className="mb-0.5 block text-xs font-semibold text-slate-700">Category</span>
        <select id={`${id}-c`} className={cx(inputClass, "text-sm")} value={categoryId ?? ""} disabled={!current || cats.length === 0} onChange={(e) => onChange({ themeId, categoryId: e.target.value || null })}>
          <option value="">{current ? (cats.length ? "— Any —" : "No categories") : "Pick a theme first"}</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {sTheme ? (
        <p className="col-span-full -mt-1 text-xs text-slate-600">
          Suggestion:{" "}
          <button type="button" className="font-semibold text-gl-blue underline" onClick={() => onChange(suggestion!)}>
            {sTheme.name}
            {sCat ? ` › ${sCat.name}` : ""}
          </button>
        </p>
      ) : null}
    </div>
  );
}
