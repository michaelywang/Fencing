"use client";

import { useMemo, useState } from "react";
import { formatDateMedium } from "@/lib/dates";
import { countExercises, doseText } from "@/lib/exercises";
import type { KnownExercise, KnownExercises } from "@/lib/suggest";
import { WeaponTag } from "@/components/badges";
import { useCurriculum } from "@/components/CurriculumContext";
import { Modal } from "@/components/coach/CoachContext";
import { ThemeSwatch } from "@/components/plan/ThemeBar";
import { Button, Notice, Spinner, cx, inputClass } from "@/components/ui";

type Tab = "practices" | "library" | "prevention";
interface Group {
  key: string;
  title: string;
  /** Color of the theme, where the group is one. */
  color?: string;
  items: Array<{ key: string; e: KnownExercise; drill?: { drillId: string; version: number } }>;
}

const OTHER = "#64748b";

/** Copies exercises into the practice from an earlier practice, the library or the injury prevention page. */
export function AddExercisesDialog({
  known,
  error,
  onClose,
  onAdd,
}: {
  known: KnownExercises | null;
  error: string | null;
  onClose: () => void;
  onAdd: (list: Array<KnownExercise & { drill?: { drillId: string; version: number } }>) => void;
}) {
  const { idx } = useCurriculum();
  const [tab, setTab] = useState<Tab>("practices");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<ReadonlyMap<string, Group["items"][number]>>(new Map());

  const groups = useMemo(() => {
    if (!known) return { practices: [], library: [], prevention: [] } as Record<Tab, Group[]>;
    const byTheme = new Map<string, Group>();
    for (const { drillId, version, ...e } of known.library) {
      const t = idx.theme(e.themeId);
      const key = t?.id ?? "other";
      if (!byTheme.has(key)) byTheme.set(key, { key: `library:${key}`, title: t?.name ?? "No theme", color: t?.color ?? OTHER, items: [] });
      byTheme.get(key)!.items.push({ key: `library:${drillId}`, e, drill: { drillId, version } });
    }
    return {
      practices: known.practices.map((p) => ({ key: p.id, title: `${formatDateMedium(p.date)}${p.title && p.title !== "Practice" ? `: ${p.title}` : ""}`, items: p.exercises.map((e, i) => ({ key: `${p.id}:${i}`, e })) })),
      library: [...byTheme.values()],
      prevention: known.prevention.map((a) => ({ key: `prevention:${a.title}`, title: a.title, items: a.exercises.map((e, i) => ({ key: `prevention:${a.title}:${i}`, e })) })),
    } as Record<Tab, Group[]>;
  }, [known, idx]);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (s: string) => words.every((w) => s.toLowerCase().includes(w));
  const shown = groups[tab].map((g) => (!words.length || hit(g.title) ? g : { ...g, items: g.items.filter((x) => hit(`${x.e.name} ${idx.theme(x.e.themeId)?.name ?? ""} ${idx.category(x.e.categoryId)?.name ?? ""}`)) })).filter((g) => g.items.length);

  const set = (items: Group["items"], on: boolean) =>
    setPicked((cur) => {
      const next = new Map(cur);
      for (const x of items) {
        if (on) next.set(x.key, x);
        else next.delete(x.key);
      }
      return next;
    });
  const tabs: Array<[Tab, string]> = [
    ["practices", "Other practices"],
    ["library", "Library"],
    ["prevention", "Injury prevention"],
  ];

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Add exercises you already have"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!picked.size} onClick={() => onAdd([...picked.values()].map((x) => ({ ...x.e, drill: x.drill })))}>
            {picked.size ? `Add ${countExercises(picked.size)}` : "Add"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Where from" className="flex flex-wrap gap-1">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx("touch-target h-9 rounded-md px-3 text-sm font-semibold", tab === k ? "bg-gl-blue text-white" : "bg-slate-100 text-slate-800 hover:bg-slate-200")}>
                {label}
              </button>
            ))}
          </div>
          <input aria-label="Search" className={cx(inputClass, "min-w-[12rem] flex-1")} placeholder="Search by exercise, theme or practice" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {!known && !error ? <Spinner label="Loading your exercises" /> : null}
        {known && !shown.length ? (
          <p className="text-sm text-slate-700">
            {words.length
              ? "Nothing matches."
              : tab === "practices"
                ? "There are no other practices with exercises yet."
                : tab === "library"
                  ? "The library is empty. Open an exercise and choose “Save to library” to keep it here."
                  : "The injury prevention page has no exercises yet."}
          </p>
        ) : null}
        <ul className="space-y-1.5">
          {shown.map((g) => {
            const on = g.items.filter((x) => picked.has(x.key)).length;
            return (
              <li key={g.key}>
                <details className="rounded-lg border border-slate-200 bg-white" open={words.length > 0 || shown.length === 1 || undefined}>
                  <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
                    {g.color ? <ThemeSwatch color={g.color} /> : null}
                    <span className="min-w-0 flex-1 font-semibold text-slate-900">{g.title}</span>
                    {!g.color ? (
                      <span aria-hidden className="hidden w-28 gap-0.5 sm:flex">
                        {g.items.map((x) => (
                          <span key={x.key} className="h-2 flex-1 first:rounded-l-full last:rounded-r-full" style={{ background: idx.theme(x.e.themeId)?.color ?? OTHER }} />
                        ))}
                      </span>
                    ) : null}
                    <span className="shrink-0 tabular-nums text-slate-600">{on ? `${on} of ${g.items.length}` : countExercises(g.items.length)}</span>
                  </summary>
                  <div className="border-t border-slate-100 px-3 py-2">
                    <button type="button" className="touch-target mb-1 text-sm font-semibold text-gl-blue underline" onClick={() => set(g.items, on < g.items.length)}>
                      {on < g.items.length ? "Pick all" : "Pick none"}
                    </button>
                    <ul className="space-y-0.5">
                      {g.items.map((x) => {
                        const t = idx.theme(x.e.themeId);
                        const dose = doseText(x.e);
                        return (
                          <li key={x.key}>
                            <label className="touch-target flex cursor-pointer items-start gap-2 rounded px-1 py-1 text-sm hover:bg-slate-50">
                              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={picked.has(x.key)} onChange={(ev) => set([x], ev.target.checked)} />
                              <span className="mt-[3px] shrink-0">
                                <ThemeSwatch color={t?.color ?? OTHER} />
                              </span>
                              <span className="min-w-0">
                                <span className="font-semibold text-slate-900">{x.e.name}</span>
                                {dose ? <span className="tabular-nums text-slate-700"> {dose}</span> : null}
                                {x.e.weapons.map((w) => (
                                  <WeaponTag key={w} weapon={w} abbr className="ml-1" />
                                ))}
                                <span className="block text-xs text-slate-600">
                                  {t?.name ?? "No theme"}
                                  {idx.category(x.e.categoryId) ? ` › ${idx.category(x.e.categoryId)!.name}` : ""}
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </div>
    </Modal>
  );
}
