"use client";

import { useId, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { THEME_WEAPONS, THEME_WEAPON_LABEL, type Curriculum } from "@/lib/curriculum";
import { useCurriculum } from "@/components/CurriculumContext";
import { useToast } from "@/components/coach/CoachContext";
import { Button, cx, inputClass } from "@/components/ui";
import { NewThemeDialog } from "./NewThemeDialog";

const NEW = "new";

/** Theme and subcategory of an exercise. Both can be added on the spot. */
export function FiledUnder({
  themeId,
  categoryId,
  onChange,
  themeRef,
  categoryRef,
  className,
}: {
  themeId: string | null;
  categoryId: string | null;
  onChange: (v: { themeId: string | null; categoryId: string | null }) => void;
  themeRef?: React.Ref<HTMLSelectElement>;
  categoryRef?: React.Ref<HTMLSelectElement>;
  className?: string;
}) {
  const { curriculum, idx, replace } = useCurriculum();
  const toast = useToast();
  const id = useId();
  const [newTheme, setNewTheme] = useState(false);
  const [newSub, setNewSub] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const theme = idx.theme(themeId);
  const subs = theme ? theme.categories.filter((c) => !c.archived || c.id === categoryId) : [];

  async function addSub() {
    const name = (newSub ?? "").trim();
    if (!theme || !name || busy) return;
    const same = theme.categories.find((c) => !c.archived && c.name.trim().toLowerCase() === name.toLowerCase());
    if (same) {
      setNewSub(null);
      return onChange({ themeId: theme.id, categoryId: same.id });
    }
    setBusy(true);
    try {
      const { category } = await api<{ category: { id: string } }>("/api/curriculum/categories", { body: { themeId: theme.id, name } });
      replace((await api<{ curriculum: Curriculum }>("/api/curriculum")).curriculum);
      setNewSub(null);
      onChange({ themeId: theme.id, categoryId: category.id });
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "The subcategory could not be added.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cx("grid gap-2 sm:grid-cols-2", className)}>
      <div className="min-w-0">
        <label htmlFor={`${id}-t`} className="mb-0.5 block text-xs font-semibold text-slate-700">
          Theme
        </label>
        <select
          id={`${id}-t`}
          ref={themeRef}
          className={inputClass}
          value={theme?.id ?? ""}
          onChange={(e) => (e.target.value === NEW ? setNewTheme(true) : onChange({ themeId: e.target.value || null, categoryId: null }))}
          style={theme ? { borderLeft: `6px solid ${theme.color}` } : undefined}
        >
          <option value="">No theme</option>
          {THEME_WEAPONS.map((w) => {
            const list = curriculum.themes.filter((t) => t.weapon === w && (!t.archived || t.id === themeId));
            return list.length ? (
              <optgroup key={w} label={w === "all" ? "Everyone" : THEME_WEAPON_LABEL[w]}>
                {list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.archived ? " (archived)" : ""}
                  </option>
                ))}
              </optgroup>
            ) : null;
          })}
          <option value={NEW}>+ New theme…</option>
        </select>
      </div>
      <div className="min-w-0">
        <label htmlFor={`${id}-c`} className="mb-0.5 block text-xs font-semibold text-slate-700">
          Subcategory <span className="font-normal text-slate-500">(optional)</span>
        </label>
        {newSub === null ? (
          <select id={`${id}-c`} ref={categoryRef} className={inputClass} value={categoryId ?? ""} disabled={!theme} onChange={(e) => (e.target.value === NEW ? setNewSub("") : onChange({ themeId, categoryId: e.target.value || null }))}>
            <option value="">{theme ? "None" : "Pick a theme first"}</option>
            {subs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            {theme ? <option value={NEW}>+ New subcategory…</option> : null}
          </select>
        ) : (
          <div className="flex gap-1">
            <input
              id={`${id}-c`}
              autoFocus
              className={inputClass}
              value={newSub}
              placeholder="Name of the subcategory"
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addSub();
                } else if (e.key === "Escape") {
                  e.stopPropagation();
                  setNewSub(null);
                }
              }}
            />
            <Button size="sm" variant="primary" className="h-9" disabled={busy || !newSub.trim()} onClick={() => void addSub()}>
              Add
            </Button>
            <Button size="sm" variant="ghost" className="h-9" aria-label="Cancel the new subcategory" onClick={() => setNewSub(null)}>
              ✕
            </Button>
          </div>
        )}
      </div>
      {newTheme ? (
        <NewThemeDialog
          onClose={() => setNewTheme(false)}
          onCreated={(t) => {
            setNewTheme(false);
            onChange({ themeId: t.id, categoryId: null });
          }}
        />
      ) : null}
    </div>
  );
}
