"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { THEME_WEAPONS, THEME_WEAPON_LABEL, levelFor, type CurriculumCategory, type CurriculumTheme, type Tallies, type ThemeWeapon } from "@/lib/curriculum";
import { useCurriculum } from "@/components/CurriculumContext";
import { ThemeChip } from "@/components/curriculum/ThemeDot";
import { Button, cx, inputClass } from "@/components/ui";
import { CheckboxField } from "@/components/editor/fields";
import { useToast } from "./CoachContext";

interface AutoMapPreview {
  rows: number;
  blocks: number;
  byTheme: Array<{ themeId: string; categoryId: string | null; count: number; examples: string[] }>;
  unmatched: number;
}

const LANE_BORDER: Record<ThemeWeapon, string> = { all: "border-shared", foil: "border-foil", epee: "border-epee", saber: "border-saber" };
const SUGGESTED_COLORS = ["#1f4f99", "#2f7a3a", "#a6192e", "#7c3aed", "#0e7490", "#b45309", "#be185d", "#4d7c0f", "#475569", "#1d3a6e"];

/**
 * Curriculum themes and categories: the map every drill is filed under.
 * Coaches add, rename, recolor and archive themes here; imports can also
 * create or update them.
 */
export function CurriculumPage({ trackId, trackName, today, tallies }: { trackId: string | null; trackName: string | null; today: string; tallies: Tallies | null }) {
  const { curriculum } = useCurriculum();
  const [showArchived, setShowArchived] = useState(false);
  const counts = useMemo(() => {
    const m = new Map<string, { done: number; planned: number; cats: Map<string | null, number> }>();
    for (const lane of tallies?.all.lanes ?? [])
      for (const t of lane.themes) m.set(t.themeId, { done: t.done, planned: t.planned, cats: new Map(t.categories.map((c) => [c.categoryId, c.done + c.planned])) });
    // weapon-specific themes count fully in their own weapon's tally (the "all" view dedupes only all-weapon parallels)
    return m;
  }, [tallies]);
  const archived = curriculum.themes.filter((t) => t.archived);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-slate-900">Curriculum themes</h1>
          <p className="max-w-3xl text-sm text-slate-600">
            Every drill can be filed under a <strong>theme</strong> (a big concept such as “Attack on the march”) and optionally a <strong>category</strong> inside it (“Compound attack”). Weeks, months and the season then show how many drills went into each theme, and where the gaps are. Each drill counts once.
          </p>
        </div>
      </div>

      {trackId ? <AutoMapPanel trackId={trackId} trackName={trackName ?? "this track"} today={today} /> : null}

      {THEME_WEAPONS.map((lane) => (
        <LaneSection key={lane} lane={lane} themes={curriculum.themes.filter((t) => t.weapon === lane && !t.archived).sort((a, b) => a.sortOrder - b.sortOrder)} counts={counts} trackName={trackName} />
      ))}

      {archived.length ? (
        <section className="rounded-lg border border-slate-200 bg-white p-3">
          <button type="button" className="text-sm font-semibold text-gl-blue underline" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived}>
            {showArchived ? "Hide" : "Show"} archived themes ({archived.length})
          </button>
          {showArchived ? (
            <ul className="mt-2 space-y-1">
              {archived.map((t) => (
                <ArchivedTheme key={t.id} theme={t} />
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function useSave() {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run<T>(fn: () => Promise<T>, ok?: string): Promise<T | null> {
    setBusy(true);
    try {
      const r = await fn();
      if (ok) toast({ message: ok, tone: "success" });
      router.refresh();
      return r;
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Could not save.", tone: "error" });
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

function LaneSection({ lane, themes, counts, trackName }: { lane: ThemeWeapon; themes: CurriculumTheme[]; counts: Map<string, { done: number; planned: number; cats: Map<string | null, number> }>; trackName: string | null }) {
  const [adding, setAdding] = useState(false);
  return (
    <section className={cx("rounded-lg border border-l-4 border-slate-200 bg-white p-3", LANE_BORDER[lane])} aria-labelledby={`lane-${lane}`} data-testid={`curriculum-lane-${lane}`}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 id={`lane-${lane}`} className="mr-auto text-lg font-bold text-slate-900">
          {THEME_WEAPON_LABEL[lane]}
          <span className="ml-2 text-sm font-normal text-slate-500">{themes.length} theme{themes.length === 1 ? "" : "s"}</span>
        </h2>
        <Button size="sm" onClick={() => setAdding(true)}>
          + Theme
        </Button>
      </div>
      {adding ? <ThemeForm lane={lane} onDone={() => setAdding(false)} /> : null}
      {themes.length === 0 && !adding ? <p className="text-sm text-slate-500">No themes yet.</p> : null}
      <ol className="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
        {themes.map((t, i) => (
          <ThemeCard key={t.id} theme={t} count={counts.get(t.id) ?? null} first={i === 0} last={i === themes.length - 1} neighbors={themes} trackName={trackName} />
        ))}
      </ol>
    </section>
  );
}

function ThemeCard({
  theme: t,
  count,
  first,
  last,
  neighbors,
  trackName,
}: {
  theme: CurriculumTheme;
  count: { done: number; planned: number; cats: Map<string | null, number> } | null;
  first: boolean;
  last: boolean;
  neighbors: CurriculumTheme[];
  trackName: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const { busy, run } = useSave();
  const done = count?.done ?? 0;
  const planned = count?.planned ?? 0;
  const lvl = levelFor(done);
  const cats = t.categories.filter((c) => !c.archived).sort((a, b) => a.sortOrder - b.sortOrder);

  async function move(dir: -1 | 1) {
    const i = neighbors.findIndex((x) => x.id === t.id);
    const other = neighbors[i + dir];
    if (!other) return;
    await run(async () => {
      // swap positions (use distinct values even if they were equal)
      const a = other.sortOrder === t.sortOrder ? t.sortOrder + dir : other.sortOrder;
      await api(`/api/curriculum/themes/${t.id}`, { method: "PATCH", body: { sortOrder: Math.max(0, a) } });
      await api(`/api/curriculum/themes/${other.id}`, { method: "PATCH", body: { sortOrder: Math.max(0, t.sortOrder) } });
    });
  }

  return (
    <li className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm" data-testid="theme-card">
      <div className="h-1.5" style={{ background: t.color }} aria-hidden />
      {editing ? (
        <div className="p-2">
          <ThemeForm lane={t.weapon} theme={t} onDone={() => setEditing(false)} />
        </div>
      ) : (
        <div className="space-y-2 p-3">
          <div className="flex items-start gap-2">
            <span className="mt-1 inline-block h-4 w-4 shrink-0 rounded" style={{ background: t.color }} aria-hidden />
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-bold leading-snug text-slate-900">{t.name}</h3>
              {t.description ? <p className="mt-0.5 whitespace-pre-line text-sm text-slate-700">{t.description}</p> : null}
            </div>
            <div className="flex shrink-0 gap-0.5">
              <IconButton label="Move up" onClick={() => move(-1)} disabled={first || busy}>
                ↑
              </IconButton>
              <IconButton label="Move down" onClick={() => move(1)} disabled={last || busy}>
                ↓
              </IconButton>
              <IconButton label={`Edit ${t.name}`} onClick={() => setEditing(true)}>
                ✎
              </IconButton>
            </div>
          </div>
          {trackName ? (
            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="rounded-full px-2 py-0.5 font-bold text-white" style={{ background: t.color }}>
                {lvl.name}
              </span>
              <span>
                <strong className="text-slate-900">{done}</strong> done{planned ? <> · <strong className="text-slate-900">{planned}</strong> planned</> : null} this season in {trackName}
              </span>
            </p>
          ) : null}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Categories</p>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {cats.map((c) => (
                <CategoryChip key={c.id} theme={t} category={c} count={count?.cats.get(c.id) ?? 0} />
              ))}
              {addingCat ? (
                <li className="w-full">
                  <CategoryForm themeId={t.id} onDone={() => setAddingCat(false)} />
                </li>
              ) : (
                <li>
                  <button type="button" className="rounded-full border border-dashed border-slate-400 px-2 py-0.5 text-xs font-semibold text-slate-600 hover:bg-slate-50" onClick={() => setAddingCat(true)}>
                    + Category
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </li>
  );
}

function CategoryChip({ theme, category: c, count }: { theme: CurriculumTheme; category: CurriculumCategory; count: number }) {
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <li className="w-full">
        <CategoryForm themeId={theme.id} category={c} onDone={() => setEditing(false)} />
      </li>
    );
  return (
    <li>
      <button
        type="button"
        onClick={() => setEditing(true)}
        title={c.description || "Edit category"}
        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold hover:brightness-95"
        style={{ borderColor: theme.color, color: theme.color, background: `color-mix(in srgb, ${theme.color} 7%, white)` }}
      >
        {c.name}
        {count ? <span className="rounded-full bg-white/80 px-1 tabular-nums text-slate-900">{count}</span> : null}
      </button>
    </li>
  );
}

function ThemeForm({ lane, theme, onDone }: { lane: ThemeWeapon; theme?: CurriculumTheme; onDone: () => void }) {
  const { curriculum } = useCurriculum();
  const [name, setName] = useState(theme?.name ?? "");
  const [description, setDescription] = useState(theme?.description ?? "");
  const [color, setColor] = useState(theme?.color ?? SUGGESTED_COLORS[curriculum.themes.filter((t) => t.weapon === lane).length % SUGGESTED_COLORS.length]);
  const [weapon, setWeapon] = useState<ThemeWeapon>(theme?.weapon ?? lane);
  const { busy, run } = useSave();
  async function save() {
    const body = { name, description, color, weapon };
    const ok = await run(
      () => (theme ? api(`/api/curriculum/themes/${theme.id}`, { method: "PATCH", body }) : api("/api/curriculum/themes", { body })),
      theme ? "Theme saved." : `Added “${name}”.`,
    );
    if (ok) onDone();
  }
  async function archive() {
    if (!theme) return;
    if (!window.confirm(`Archive “${theme.name}”? Drills already filed under it keep their label; it stops appearing in pickers and progress.`)) return;
    const ok = await run(() => api(`/api/curriculum/themes/${theme.id}`, { method: "PATCH", body: { archived: true } }), "Theme archived.");
    if (ok) onDone();
  }
  return (
    <div className="space-y-2 rounded-md border border-slate-300 bg-slate-50 p-2" data-testid="theme-form">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="mb-0.5 block text-xs font-semibold text-slate-700">Theme name</span>
          <input className={inputClass} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Attack on the march" autoFocus />
        </label>
        <label className="block">
          <span className="mb-0.5 block text-xs font-semibold text-slate-700">Color</span>
          <span className="flex items-center gap-1">
            <input type="color" className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-white" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Theme color" />
            <span className="hidden flex-wrap gap-0.5 sm:flex">
              {SUGGESTED_COLORS.slice(0, 6).map((c) => (
                <button key={c} type="button" className={cx("h-5 w-5 rounded-full border-2", c === color ? "border-slate-900" : "border-white")} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Use ${c}`} />
              ))}
            </span>
          </span>
        </label>
      </div>
      <label className="block">
        <span className="mb-0.5 block text-xs font-semibold text-slate-700">What it means (shown to coaches and students)</span>
        <textarea className={cx(inputClass, "min-h-[4rem]")} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} placeholder="One or two sentences: what fencers learn in this theme." />
      </label>
      <label className="block w-48">
        <span className="mb-0.5 block text-xs font-semibold text-slate-700">Weapon</span>
        <select className={inputClass} value={weapon} onChange={(e) => setWeapon(e.target.value as ThemeWeapon)}>
          {THEME_WEAPONS.map((w) => (
            <option key={w} value={w}>
              {THEME_WEAPON_LABEL[w]}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={save} disabled={busy || !name.trim()}>
          {busy ? "Saving…" : theme ? "Save theme" : "Add theme"}
        </Button>
        <Button size="sm" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
        {theme ? (
          <Button size="sm" variant="ghost" className="ml-auto text-red-700" onClick={archive} disabled={busy}>
            Archive theme
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function CategoryForm({ themeId, category, onDone }: { themeId: string; category?: CurriculumCategory; onDone: () => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const { busy, run } = useSave();
  async function save() {
    const ok = await run(
      () => (category ? api(`/api/curriculum/categories/${category.id}`, { method: "PATCH", body: { name, description } }) : api("/api/curriculum/categories", { body: { themeId, name, description } })),
      category ? "Category saved." : `Added “${name}”.`,
    );
    if (ok) onDone();
  }
  async function archive() {
    if (!category) return;
    const ok = await run(() => api(`/api/curriculum/categories/${category.id}`, { method: "PATCH", body: { archived: true } }), "Category archived.");
    if (ok) onDone();
  }
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-md border border-slate-300 bg-slate-50 p-2">
      <label className="block min-w-[10rem] flex-1">
        <span className="mb-0.5 block text-xs font-semibold text-slate-700">Category</span>
        <input className={inputClass} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Compound attack" autoFocus onKeyDown={(e) => e.key === "Enter" && name.trim() && void save()} />
      </label>
      <label className="block min-w-[12rem] flex-[2]">
        <span className="mb-0.5 block text-xs font-semibold text-slate-700">Note (optional)</span>
        <input className={inputClass} value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <Button size="sm" variant="primary" onClick={save} disabled={busy || !name.trim()}>
        {category ? "Save" : "Add"}
      </Button>
      <Button size="sm" onClick={onDone} disabled={busy}>
        Cancel
      </Button>
      {category ? (
        <Button size="sm" variant="ghost" className="text-red-700" onClick={archive} disabled={busy}>
          Archive
        </Button>
      ) : null}
    </div>
  );
}

function ArchivedTheme({ theme: t }: { theme: CurriculumTheme }) {
  const { busy, run } = useSave();
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <span className="inline-block h-3 w-3 rounded" style={{ background: t.color }} aria-hidden />
      <span className="font-semibold text-slate-700">{t.name}</span>
      <span className="text-xs text-slate-500">{THEME_WEAPON_LABEL[t.weapon]}</span>
      <Button size="sm" variant="ghost" className="text-gl-blue" disabled={busy} onClick={() => run(() => api(`/api/curriculum/themes/${t.id}`, { method: "PATCH", body: { archived: false } }), "Theme restored.")}>
        Restore
      </Button>
    </li>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="touch-target flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-30">
      {children}
    </button>
  );
}

function AutoMapPanel({ trackId, trackName, today }: { trackId: string; trackName: string; today: string }) {
  const toast = useToast();
  const router = useRouter();
  const [preview, setPreview] = useState<AutoMapPreview | null>(null);
  const [futureOnly, setFutureOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const body = { trackId, from: futureOnly ? today : null };
  async function load() {
    setBusy(true);
    try {
      setPreview(await api<AutoMapPreview>("/api/curriculum/automap", { body }));
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Could not load suggestions.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    setBusy(true);
    try {
      const r = await api<{ rows: number; blocks: number }>("/api/curriculum/automap", { body: { ...body, apply: true } });
      toast({ message: `Filed ${r.blocks} drill${r.blocks === 1 ? "" : "s"} in ${r.rows} practice${r.rows === 1 ? "" : "s"} under themes (saved as drafts in ${trackName}).`, tone: "success" });
      setPreview(null);
      router.refresh();
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Could not apply suggestions.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-lg border border-gl-blue/30 bg-gl-blue-soft p-3" data-testid="automap">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h2 className="text-base font-bold text-slate-900">Suggest themes for unfiled drills</h2>
          <p className="text-sm text-slate-700">Reads each drill&apos;s title and cues in <strong>{trackName}</strong> and proposes a theme. Nothing changes until you apply; drills you already filed are never touched.</p>
        </div>
        <CheckboxField label="Only today and later" checked={futureOnly} onChange={(v) => { setFutureOnly(v); setPreview(null); }} />
        <Button size="sm" onClick={load} disabled={busy}>
          {busy && !preview ? "Reading…" : preview ? "Refresh" : "Preview suggestions"}
        </Button>
      </div>
      {preview ? (
        <div className="mt-2 space-y-2">
          {preview.blocks === 0 ? (
            <p className="text-sm text-slate-700">Nothing to suggest — every drill is filed{preview.unmatched ? `, except ${preview.unmatched} that didn't match any theme (file those by hand)` : ""}.</p>
          ) : (
            <>
              <p className="text-sm text-slate-800">
                <strong>{preview.blocks}</strong> drill{preview.blocks === 1 ? "" : "s"} in <strong>{preview.rows}</strong> practice{preview.rows === 1 ? "" : "s"} would be filed{preview.unmatched ? `; ${preview.unmatched} didn't match anything and stay unfiled` : ""}.
              </p>
              <ul className="max-h-80 space-y-1 overflow-y-auto rounded-md border border-slate-200 bg-white p-2">
                {preview.byTheme.map((g) => (
                  <li key={`${g.themeId}|${g.categoryId}`} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="w-8 text-right font-bold tabular-nums text-slate-900">{g.count}</span>
                    <ThemeChip themeId={g.themeId} categoryId={g.categoryId} />
                    <span className="truncate text-xs text-slate-500">e.g. {g.examples.filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={apply} disabled={busy}>
                  {busy ? "Applying…" : `File ${preview.blocks} drills (drafts)`}
                </Button>
                <Button size="sm" onClick={() => setPreview(null)} disabled={busy}>
                  Cancel
                </Button>
              </div>
              <p className="text-xs text-slate-600">Suggestions are saved to {trackName}&apos;s working copies. Students see them after you publish. You can change any drill&apos;s theme in the editor.</p>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
