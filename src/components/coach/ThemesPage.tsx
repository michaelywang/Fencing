"use client";

import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { readableOn } from "@/lib/appearance";
import { THEME_COLORS, THEME_WEAPONS, THEME_WEAPON_LABEL, type Curriculum, type CurriculumCategory, type CurriculumTheme, type ThemeWeapon } from "@/lib/curriculum";
import { countExercises } from "@/lib/exercises";
import { useCurriculum } from "@/components/CurriculumContext";
import { ColorSwatches } from "@/components/curriculum/ColorSwatches";
import { NewThemeDialog } from "@/components/curriculum/NewThemeDialog";
import { SelectField, TextArea, TextField } from "@/components/editor/fields";
import { ThemeSwatch } from "@/components/plan/ThemeBar";
import { Button, cx, inputClass } from "@/components/ui";
import { Modal, useToast } from "./CoachContext";

/** Exercises this season, by theme id and by subcategory id. */
export type ThemeCounts = Record<string, number>;

/**
 * Themes and their subcategories: the headings and colors of every practice.
 * Renaming or recoloring one changes it everywhere, in past practices too.
 */
export function ThemesPage({ counts, trackName }: { counts: ThemeCounts; trackName: string | null }) {
  const { curriculum } = useCurriculum();
  const [adding, setAdding] = useState(false);
  const live = curriculum.themes.filter((t) => !t.archived);
  const archived = curriculum.themes.filter((t) => t.archived);
  const oneWeapon = live.filter((t) => t.weapon !== "all");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="mr-auto max-w-2xl">
          <h1 className="text-xl font-bold text-slate-900">Themes</h1>
          <p className="mt-1 text-sm text-slate-700">
            Every exercise goes under a theme, and under a subcategory if you like. Students see these names and colors on every practice, and the Practices page adds up what the team worked on. Change them whenever you want: past practices follow.
          </p>
        </div>
        <Button variant="primary" onClick={() => setAdding(true)}>
          + New theme
        </Button>
      </div>

      <ThemeList themes={live.filter((t) => t.weapon === "all")} counts={counts} trackName={trackName} />

      {oneWeapon.length ? (
        <section className="space-y-3" aria-labelledby="one-weapon">
          <div className="border-t border-slate-300 pt-4">
            <h2 id="one-weapon" className="text-lg font-bold text-slate-900">
              Themes for one weapon
            </h2>
            <p className="text-sm text-slate-700">For work that only one weapon does. In a practice they are one tap away under “Themes for one weapon”.</p>
          </div>
          {THEME_WEAPONS.filter((w) => w !== "all").map((w) => {
            const mine = oneWeapon.filter((t) => t.weapon === w);
            return mine.length ? (
              <div key={w} className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">{THEME_WEAPON_LABEL[w]}</h3>
                <ThemeList themes={mine} counts={counts} trackName={trackName} />
              </div>
            ) : null;
          })}
        </section>
      ) : null}

      {archived.length ? (
        <details className="rounded-lg border border-slate-200 bg-white px-3 py-2">
          <summary className="touch-target cursor-pointer text-sm font-semibold text-gl-blue">Archived themes ({archived.length})</summary>
          <ul className="mt-2 space-y-1">
            {archived.map((t) => (
              <Archived key={t.id} color={t.color} name={`${t.name}${t.weapon === "all" ? "" : ` (${THEME_WEAPON_LABEL[t.weapon]})`}`} path={`/api/curriculum/themes/${t.id}`} />
            ))}
          </ul>
        </details>
      ) : null}

      {adding ? <NewThemeDialog onClose={() => setAdding(false)} onCreated={() => setAdding(false)} /> : null}
    </div>
  );
}

/** Saves, then shows the latest themes here and everywhere else in the planner. */
function useSave() {
  const toast = useToast();
  const { replace } = useCurriculum();
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>, done?: string): Promise<boolean> {
    setBusy(true);
    try {
      await fn();
      replace((await api<{ curriculum: Curriculum }>("/api/curriculum")).curriculum);
      if (done) toast({ message: done, tone: "success" });
      return true;
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "This could not be saved.", tone: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

/** The list with one item moved a step, as ids. */
function moved(list: ReadonlyArray<{ id: string }>, id: string, dir: -1 | 1): string[] {
  const ids = list.map((x) => x.id);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (j < 0 || j >= ids.length) return ids;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return ids;
}

function ThemeList({ themes, counts, trackName }: { themes: CurriculumTheme[]; counts: ThemeCounts; trackName: string | null }) {
  const { busy, run } = useSave();
  const move = (id: string, dir: -1 | 1) => run(() => api("/api/curriculum/order", { body: { kind: "themes", ids: moved(themes, id, dir) } }));
  return (
    <ol className="grid items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
      {themes.map((t, i) => (
        <ThemeCard
          key={t.id}
          theme={t}
          counts={counts}
          trackName={trackName}
          up={i === 0 || busy ? null : () => void move(t.id, -1)}
          down={i === themes.length - 1 || busy ? null : () => void move(t.id, 1)}
        />
      ))}
    </ol>
  );
}

function ThemeCard({ theme: t, counts, trackName, up, down }: { theme: CurriculumTheme; counts: ThemeCounts; trackName: string | null; up: (() => void) | null; down: (() => void) | null }) {
  const [editing, setEditing] = useState(false);
  /** The subcategory being edited, or "new". */
  const [sub, setSub] = useState<string | null>(null);
  const subs = t.categories.filter((c) => !c.archived);
  const gone = t.categories.filter((c) => c.archived);
  const n = counts[t.id] ?? 0;
  const onColor = "touch-target flex h-8 min-w-8 items-center justify-center rounded px-1.5 text-sm font-semibold leading-none hover:bg-white/20 disabled:opacity-30";

  return (
    <li className="overflow-hidden rounded-lg border border-slate-300 bg-white" data-testid="theme-card">
      <div className="flex items-center gap-2 py-1.5 pl-3 pr-1.5" style={{ background: t.color, color: readableOn(t.color) }}>
        <h3 className="min-w-0 flex-1 font-display text-xl font-bold uppercase leading-tight tracking-tight">{t.name}</h3>
        <button type="button" className={onColor} aria-label={`Move ${t.name} up`} title="Move up" disabled={!up} onClick={() => up?.()}>
          ↑
        </button>
        <button type="button" className={onColor} aria-label={`Move ${t.name} down`} title="Move down" disabled={!down} onClick={() => down?.()}>
          ↓
        </button>
        <button type="button" className={cx(onColor, "underline")} aria-label={`Edit ${t.name}`} onClick={() => setEditing(true)}>
          Edit
        </button>
      </div>
      <div className="space-y-2.5 px-3 py-2.5">
        {t.description ? <p className="whitespace-pre-line text-sm leading-snug text-slate-700">{t.description}</p> : null}
        {trackName ? <p className="text-sm font-semibold tabular-nums text-slate-900">{n ? `${countExercises(n)} this season` : "Not used yet this season"}</p> : null}
        <ul className="flex flex-wrap gap-1.5" aria-label={`Subcategories of ${t.name}`}>
          {subs.map((c, i) =>
            sub === c.id ? (
              <li key={c.id} className="w-full">
                <SubForm theme={t} category={c} index={i} siblings={subs} onDone={() => setSub(null)} />
              </li>
            ) : (
              <li key={c.id}>
                <button type="button" onClick={() => setSub(c.id)} className="touch-target inline-flex min-h-8 items-center gap-1.5 rounded-full border bg-white px-2.5 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50" style={{ borderColor: t.color }}>
                  {c.name}
                  {counts[c.id] ? <span className="font-normal tabular-nums text-slate-600">{counts[c.id]}</span> : null}
                  <span className="sr-only">Edit</span>
                </button>
              </li>
            ),
          )}
          {sub === "new" ? (
            <li className="w-full">
              <SubForm theme={t} index={subs.length} siblings={subs} onDone={() => setSub(null)} />
            </li>
          ) : (
            <li>
              <button type="button" className="touch-target min-h-8 rounded-full border border-dashed border-slate-500 px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setSub("new")}>
                + Subcategory
              </button>
            </li>
          )}
        </ul>
        {gone.length ? (
          <details className="text-sm">
            <summary className="touch-target cursor-pointer font-semibold text-gl-blue">Archived subcategories ({gone.length})</summary>
            <ul className="mt-1 space-y-1">
              {gone.map((c) => (
                <Archived key={c.id} color={t.color} name={c.name} path={`/api/curriculum/categories/${c.id}`} />
              ))}
            </ul>
          </details>
        ) : null}
      </div>
      {editing ? <EditTheme theme={t} used={n} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}

function EditTheme({ theme: t, used, onClose }: { theme: CurriculumTheme; used: number; onClose: () => void }) {
  const [name, setName] = useState(t.name);
  const [description, setDescription] = useState(t.description);
  const [color, setColor] = useState(t.color);
  const [weapon, setWeapon] = useState<ThemeWeapon>(t.weapon);
  const { busy, run } = useSave();
  const save = (body: Record<string, unknown>, done: string) => run(() => api(`/api/curriculum/themes/${t.id}`, { method: "PATCH", body }), done).then((ok) => ok && onClose());
  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${t.name}`}
      footer={
        <>
          <Button variant="ghost" className="mr-auto" disabled={busy} onClick={() => void save({ archived: true }, `“${t.name}” is archived. You can bring it back at the bottom of this page.`)}>
            Archive
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={() => void save({ name, description, color, weapon }, "Theme saved.")}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <TextField label="Name" value={name} onChange={setName} />
        <ColorSwatches label="Color" value={color} onChange={setColor} options={THEME_COLORS} />
        <TextArea label="What it means" hint="(optional, students see it on the Practices page)" rows={2} value={description} onChange={setDescription} placeholder="One sentence is enough." />
        <SelectField label="For" value={weapon} onChange={setWeapon} options={THEME_WEAPONS.map((w) => ({ value: w, label: w === "all" ? "Everyone" : `${THEME_WEAPON_LABEL[w]} only` }))} />
        <p className="text-xs text-slate-600">
          Archive a theme you no longer plan with. {used ? `The ${countExercises(used)} filed under it this season keep it.` : "Practices that already use it keep it."}
        </p>
      </div>
    </Modal>
  );
}

/** Add, rename, reorder or archive one subcategory. */
function SubForm({ theme, category: c, index, siblings, onDone }: { theme: CurriculumTheme; category?: CurriculumCategory; index: number; siblings: CurriculumCategory[]; onDone: () => void }) {
  const [name, setName] = useState(c?.name ?? "");
  const { busy, run } = useSave();
  const adding = useRef<Promise<unknown>>(Promise.resolve());
  const small = "touch-target flex h-9 min-w-9 items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-35";
  async function rename(id: string, typed: string) {
    if (typed === c?.name || (await run(() => api(`/api/curriculum/categories/${id}`, { method: "PATCH", body: { name: typed } })))) onDone();
  }
  /** The field is free for the next name right away. Names are added one after another, in the order typed. */
  function add(typed: string) {
    setName("");
    adding.current = adding.current
      .then(() => run(() => api("/api/curriculum/categories", { body: { themeId: theme.id, name: typed } })))
      .then((ok) => (ok ? undefined : setName((next) => next || typed)));
  }
  function save() {
    const typed = name.trim();
    if (!typed) return;
    if (!c) add(typed);
    else if (!busy) void rename(c.id, typed);
  }
  const move = (dir: -1 | 1) => run(() => api("/api/curriculum/order", { body: { kind: "categories", ids: moved(siblings, c!.id, dir) } }));
  return (
    <form
      className="flex flex-wrap items-center gap-1.5 rounded-md bg-slate-100 p-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onDone();
      }}
    >
      <input aria-label={c ? `Rename ${c.name}` : `New subcategory of ${theme.name}`} className={cx(inputClass, "min-w-[10rem] flex-1")} value={name} maxLength={120} autoFocus placeholder="e.g. Parry and riposte" onChange={(e) => setName(e.target.value)} />
      {c ? (
        <>
          <button type="button" className={small} aria-label="Move up" title="Move up" disabled={busy || index === 0} onClick={() => void move(-1)}>
            ↑
          </button>
          <button type="button" className={small} aria-label="Move down" title="Move down" disabled={busy || index === siblings.length - 1} onClick={() => void move(1)}>
            ↓
          </button>
          <button
            type="button"
            className={small}
            disabled={busy}
            onClick={() => void run(() => api(`/api/curriculum/categories/${c.id}`, { method: "PATCH", body: { archived: true } }), `“${c.name}” is archived. Exercises that use it keep it.`).then((ok) => ok && onDone())}
          >
            Archive
          </button>
        </>
      ) : null}
      <span className="ml-auto flex gap-1.5">
        <Button size="sm" className="h-9" onClick={onDone}>
          {c ? "Cancel" : "Done"}
        </Button>
        <Button size="sm" className="h-9" type="submit" variant="primary" disabled={(Boolean(c) && busy) || !name.trim()}>
          {c ? "Save" : "Add"}
        </Button>
      </span>
    </form>
  );
}

function Archived({ color, name, path }: { color: string; name: string; path: string }) {
  const { busy, run } = useSave();
  return (
    <li className="flex items-center gap-2 text-sm">
      <ThemeSwatch color={color} />
      <span className="min-w-0 flex-1 text-slate-800">{name}</span>
      <Button size="sm" disabled={busy} onClick={() => void run(() => api(path, { method: "PATCH", body: { archived: false } }), `“${name}” is back.`)}>
        Restore
      </Button>
    </li>
  );
}
