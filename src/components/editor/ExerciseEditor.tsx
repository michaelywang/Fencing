"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { readableOn } from "@/lib/appearance";
import { THEME_WEAPONS, THEME_WEAPON_LABEL, type CurriculumTheme } from "@/lib/curriculum";
import { formatMonthDay } from "@/lib/dates";
import {
  blockFromText,
  countExercises,
  countSets,
  doseText,
  emptyBlock,
  groupByTheme,
  hasDetailed,
  insertBlocks,
  isBlank,
  moveCategory,
  moveExercise,
  moveTheme,
  patchExercise,
  simplifyBlocks,
  simplifyExercise,
  themeMix,
  themePatch,
  toExercises,
  totalSets,
  type Exercise,
  type ThemeGroup,
} from "@/lib/exercises";
import { newBlockId } from "@/lib/practice";
import type { Block, EventDoc } from "@/lib/schemas";
import { NOTHING_KNOWN, lastWithTheme, uniqueKnown, type KnownExercise, type KnownExercises } from "@/lib/suggest";
import { WeaponTag } from "@/components/badges";
import { useCoach, useToast } from "@/components/coach/CoachContext";
import { useCurriculum } from "@/components/CurriculumContext";
import { NewThemeDialog } from "@/components/curriculum/NewThemeDialog";
import { ThemeBar, ThemeSwatch } from "@/components/plan/ThemeBar";
import { Button, Notice, cx } from "@/components/ui";
import { AddExercisesDialog } from "./AddExercisesDialog";
import { REP_NOTES } from "./DoseFields";
import { ExerciseForm } from "./ExerciseForm";
import { TextField } from "./fields";

type Update = (fn: (d: EventDoc) => EventDoc) => void;

/** A new row with nothing typed yet. It joins the practice with the first letter, so empty rows are never saved. */
interface Draft {
  block: Block;
  /** Goes after this exercise; null = at the end of its theme. */
  after: string | null;
}

/**
 * The practice as the coach writes it: themes in their colors, each with its
 * exercises, sets and reps. The order here is the order students see.
 */
export function ExerciseEditor({ doc, update, eventId, trackId }: { doc: EventDoc; update: Update; eventId: string; trackId: string }) {
  const toast = useToast();
  const { today } = useCoach();
  const { curriculum, idx } = useCurriculum();
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  /** The row that was just filed under another theme or subcategory, and the field that did it. */
  const [refocus, setRefocus] = useState<{ id: string; field: "theme" | "category" } | null>(null);
  const [dialog, setDialog] = useState<"copy" | "theme" | null>(null);
  const known = useKnown(trackId, doc.date, eventId);
  /** Today's and past practices: record what actually happened. */
  const logMode = doc.date <= today;

  const blocks = useMemo(() => (draft ? insertBlocks(doc.blocks, [draft.block], curriculum, draft.after) : doc.blocks), [doc.blocks, draft, curriculum]);
  const list = useMemo(() => {
    const blank = new Set(blocks.filter(isBlank).map((b) => b.id));
    return toExercises(blocks, curriculum).filter((e) => e.id === openId || !blank.has(e.id));
  }, [blocks, curriculum, openId]);
  const groups = useMemo(() => groupByTheme(list), [list]);
  const written = list.filter((e) => e.id !== draft?.block.id);
  const suggestions = useMemo(() => uniqueKnown(known.data ?? NOTHING_KNOWN), [known.data]);
  const notes = useMemo(() => [...new Set([...suggestions.map((s) => s.repsNote.trim()).filter((n) => n && n.length <= 80), ...REP_NOTES])].slice(0, 40), [suggestions]);

  const setBlocks = (fn: (blocks: Block[]) => Block[]) => update((d) => ({ ...d, blocks: fn(d.blocks) }));
  const undo = (before: Block[]) => ({ label: "Undo", onClick: () => setBlocks(() => before) });

  function open(id: string | null) {
    setDraft(null);
    setRefocus(null);
    setOpenId(id);
    if (id) known.need();
  }

  function startRow(patch: Partial<Block>, after: string | null) {
    const block = emptyBlock(patch);
    setDraft({ block, after });
    setRefocus(null);
    setOpenId(block.id);
    known.need();
  }

  /** New row under a theme (and the subcategory being filled). */
  const addTo = (g: Pick<ThemeGroup, "theme">, category: { id: string } | null, after: string | null) => startRow(themePatch(idx.theme(g.theme.id), category?.id ?? null), after);

  function change(e: Exercise, patch: Partial<Block>) {
    if ("themeId" in patch) setRefocus({ id: e.id, field: patch.themeId === e.theme.id ? "category" : "theme" });
    if (draft?.block.id === e.id) {
      const block = { ...draft.block, ...patch };
      if (isBlank(block)) return setDraft({ ...draft, block });
      const after = draft.after;
      setDraft(null);
      setBlocks((bs) => insertBlocks(bs, [block], curriculum, after));
      return;
    }
    setBlocks((bs) => patchExercise(bs, e.id, patch, curriculum));
  }

  function remove(e: Exercise) {
    if (draft?.block.id === e.id) return open(null);
    const before = doc.blocks;
    setBlocks((bs) => bs.filter((b) => !e.ids.includes(b.id)));
    setOpenId(null);
    toast({ message: `Removed “${e.name || "exercise without a name"}”.`, action: undo(before) });
  }

  function duplicate(e: Exercise) {
    const copy = { ...simplifyExercise(e, blocks, curriculum), id: newBlockId(), done: null };
    setBlocks((bs) => insertBlocks(bs, [copy], curriculum, e.id));
    open(copy.id);
  }

  function addKnown(items: Array<KnownExercise & { drill?: { drillId: string; version: number } }>, message: string) {
    const before = doc.blocks;
    const now = new Date().toISOString();
    const added = items.map((x) => blockFromText(x, curriculum, x.drill ? { source: { ...x.drill, copiedAt: now, title: x.name } } : {}));
    open(null);
    setBlocks((bs) => insertBlocks(bs, added, curriculum));
    toast({ message, tone: "success", action: undo(before) });
  }

  function simplify() {
    const before = doc.blocks;
    open(null);
    setBlocks((bs) => simplifyBlocks(bs, curriculum));
    toast({ message: "This practice is now sets and reps only. The longer text stays in History and in the practice log.", tone: "success", action: undo(before) });
  }

  const setDone = (e: Exercise, done: boolean | null) => setBlocks((bs) => bs.map((b) => (e.ids.includes(b.id) ? { ...b, done } : b)));

  function row(e: Exercise, siblings: readonly Exercise[], g: ThemeGroup) {
    const i = siblings.indexOf(e);
    const isDraft = draft?.block.id === e.id;
    const step = (dir: -1 | 1) => () => setBlocks((bs) => moveExercise(bs, e.id, dir, curriculum));
    const move = { up: isDraft || i === 0 ? null : step(-1), down: isDraft || i === siblings.length - 1 ? null : step(1) };
    if (openId !== e.id) return <Row e={e} log={logMode ? (done) => setDone(e, done) : null} onOpen={() => open(e.id)} move={move} />;
    return (
      <ExerciseForm
        exercise={e}
        block={blocks.find((b) => b.id === e.id)!}
        fresh={isDraft && !refocus}
        known={suggestions}
        notes={notes}
        skip={list.filter((x) => x.id !== e.id).map((x) => x.name)}
        refocus={refocus?.id === e.id ? refocus.field : null}
        onChange={(patch) => change(e, patch)}
        onNext={() => addTo(g, e.category, e.id)}
        onClose={() => open(null)}
        onDuplicate={() => duplicate(e)}
        onRemove={() => remove(e)}
        move={move}
      />
    );
  }

  const unused = curriculum.themes.filter((t) => !t.archived && !groups.some((g) => g.theme.id === t.id));
  const unnamed = written.filter((e) => !e.name && e.id !== openId).length;

  return (
    <div className="space-y-3">
      <TextField label="Focus" hint="(optional, shown under the title)" value={doc.theme} onChange={(v) => update((d) => ({ ...d, theme: v }))} placeholder="e.g. Distance and footwork" />

      {hasDetailed(doc.blocks) ? (
        <Notice tone="info">
          <p>
            This practice was written in the older, longer format. Students already see the short version below. You can keep it as it is, or{" "}
            <button type="button" className="font-semibold underline" onClick={simplify}>
              simplify this practice
            </button>{" "}
            so that only the short version is kept.
          </p>
        </Notice>
      ) : null}
      {logMode && written.length ? <LogBanner list={written} onRest={() => setBlocks((bs) => bs.map((b) => (b.done === null ? { ...b, done: true } : b)))} /> : null}
      {unnamed ? <Notice tone="warn">{unnamed === 1 ? "One exercise has no name yet. Students don’t see it." : `${unnamed} exercises have no name yet. Students don’t see them.`}</Notice> : null}

      {written.length ? (
        <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <p className="flex items-baseline justify-between text-sm">
            <strong className="text-slate-900">At a glance</strong>
            <span className="tabular-nums text-slate-600">
              {countExercises(written.length)} · {countSets(totalSets(written))}
            </span>
          </p>
          <ThemeBar mix={themeMix(written)} />
        </div>
      ) : null}

      {groups.map((g, gi) => {
        const last = g.subs.at(-1)?.exercises.at(-1) ?? null;
        const lastTime = g.theme.id && g.count === 1 && draft && g.subs[0].exercises[0].id === draft.block.id && known.data ? lastWithTheme(known.data, g.theme.id, doc.date) : null;
        const named = g.subs.filter((s) => s.category).length;
        const mine = written.filter((e) => e.theme.key === g.theme.key);
        return (
          <section key={g.theme.key} aria-label={g.theme.name} className="rounded-lg border border-slate-300 bg-white" data-testid="theme-section">
            <header className="flex items-center gap-2 rounded-t-[7px] py-1.5 pl-3 pr-1.5" style={{ background: g.theme.color, color: readableOn(g.theme.color) }}>
              <h3 className="min-w-0 flex-1 font-display text-xl font-bold uppercase leading-tight tracking-tight">{g.theme.name}</h3>
              {mine.length ? <span className="shrink-0 text-sm font-semibold tabular-nums">{countSets(totalSets(mine))}</span> : null}
              {groups.length > 1 ? (
                <span className="flex shrink-0">
                  <Arrow label={`Move ${g.theme.name} up`} dir={-1} disabled={gi === 0} onClick={() => setBlocks((bs) => moveTheme(bs, g.theme.key, -1, curriculum))} onColor />
                  <Arrow label={`Move ${g.theme.name} down`} dir={1} disabled={gi === groups.length - 1} onClick={() => setBlocks((bs) => moveTheme(bs, g.theme.key, 1, curriculum))} onColor />
                </span>
              ) : null}
            </header>
            {g.subs.map((s) => (
              <div key={s.category?.id ?? "none"}>
                {s.category ? (
                  <div className="flex items-center border-t border-slate-200 px-3 py-0.5" style={{ background: `color-mix(in srgb, ${g.theme.color} 10%, white)` }}>
                    <h4 className="min-w-0 flex-1 text-sm font-bold text-slate-800">{s.category.name}</h4>
                    {named > 1 ? (
                      <span className="flex shrink-0">
                        <Arrow label={`Move ${s.category.name} up`} dir={-1} disabled={!g.subs[g.subs.indexOf(s) - 1]?.category} onClick={() => setBlocks((bs) => moveCategory(bs, s.category!.id, -1, curriculum))} />
                        <Arrow label={`Move ${s.category.name} down`} dir={1} disabled={g.subs.indexOf(s) === g.subs.length - 1} onClick={() => setBlocks((bs) => moveCategory(bs, s.category!.id, 1, curriculum))} />
                      </span>
                    ) : null}
                  </div>
                ) : null}
                <ol>
                  {s.exercises.map((e) => (
                    <li key={e.id} className="border-t border-slate-200 first:border-t-0">
                      {row(e, s.exercises, g)}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {lastTime ? (
              <button type="button" className="block w-full border-t border-dashed border-slate-300 px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => addKnown(lastTime.exercises, `Copied ${countExercises(lastTime.exercises.length)} from ${formatMonthDay(lastTime.practice.date)}.`)}>
                <span className="font-semibold text-gl-blue underline">Same as {formatMonthDay(lastTime.practice.date)}</span>{" "}
                <span className="text-slate-600">
                  {lastTime.exercises
                    .slice(0, 4)
                    .map((x) => x.name)
                    .join(" · ")}
                  {lastTime.exercises.length > 4 ? ` · ${lastTime.exercises.length - 4} more` : ""}
                </span>
              </button>
            ) : null}
            {draft && list.find((e) => e.id === draft.block.id)?.theme.key === g.theme.key ? null : (
              <div className="border-t border-slate-200 px-1.5 py-1">
                <Button size="sm" variant="ghost" className="text-gl-blue" onClick={() => addTo(g, last?.category ?? null, last?.id ?? null)}>
                  + Add exercise
                </Button>
              </div>
            )}
          </section>
        );
      })}

      <section aria-label="Add a theme" className={cx("space-y-2.5 rounded-lg border border-dashed border-slate-400 bg-white px-3 py-3", !groups.length && "py-4")}>
        <h3 className="text-sm font-bold text-slate-900">{groups.length ? "Add a theme" : "What are you working on? Pick a theme to start."}</h3>
        <ThemeChips themes={unused.filter((t) => t.weapon === "all")} onPick={(t) => startRow(themePatch(t, null), null)}>
          <button type="button" onClick={() => setDialog("theme")} className="touch-target h-9 rounded-full border border-dashed border-slate-500 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            + New theme
          </button>
        </ThemeChips>
        {THEME_WEAPONS.filter((w) => w !== "all" && unused.some((t) => t.weapon === w)).length ? (
          <details className="text-sm">
            <summary className="touch-target cursor-pointer font-semibold text-gl-blue">Themes for one weapon</summary>
            <div className="mt-2 space-y-2">
              {THEME_WEAPONS.filter((w) => w !== "all").map((w) => {
                const mine = unused.filter((t) => t.weapon === w);
                return mine.length ? (
                  <div key={w} className="space-y-1">
                    <p className="text-xs font-bold text-slate-600">{THEME_WEAPON_LABEL[w]}</p>
                    <ThemeChips themes={mine} onPick={(t) => startRow(themePatch(t, null), null)} />
                  </div>
                ) : null;
              })}
            </div>
          </details>
        ) : null}
        <p className="border-t border-slate-200 pt-2.5">
          <Button
            size="sm"
            onClick={() => {
              known.need();
              setDialog("copy");
            }}
          >
            Copy from another practice or the library…
          </Button>
        </p>
      </section>

      {dialog === "copy" ? (
        <AddExercisesDialog
          known={known.data}
          error={known.error}
          onClose={() => setDialog(null)}
          onAdd={(items) => {
            setDialog(null);
            addKnown(items, `Added ${countExercises(items.length)}.`);
          }}
        />
      ) : null}
      {dialog === "theme" ? (
        <NewThemeDialog
          onClose={() => setDialog(null)}
          onCreated={(t) => {
            setDialog(null);
            startRow(themePatch(t, null), null);
          }}
        />
      ) : null}
    </div>
  );
}

/** Exercises to offer, fetched the first time they are needed. */
function useKnown(track: string, date: string, except: string) {
  const [state, setState] = useState<{ data: KnownExercises | null; error: string | null }>({ data: null, error: null });
  const asked = useRef<string | null>(null);
  const need = useCallback(() => {
    const key = `${track}|${date}|${except}`;
    if (asked.current === key) return;
    asked.current = key;
    api<KnownExercises>(`/api/exercises?${new URLSearchParams({ track, date, except })}`)
      .then((data) => setState({ data, error: null }))
      .catch((e) => {
        asked.current = null;
        setState((s) => ({ ...s, error: e instanceof ApiError ? e.message : "Your earlier exercises could not be loaded." }));
      });
  }, [track, date, except]);
  return { ...state, need };
}

function ThemeChips({ themes, onPick, children }: { themes: readonly CurriculumTheme[]; onPick: (t: CurriculumTheme) => void; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {themes.map((t) => (
        <button key={t.id} type="button" onClick={() => onPick(t)} className="touch-target inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 hover:bg-slate-50" style={{ borderColor: t.color }}>
          <ThemeSwatch color={t.color} />
          {t.name}
        </button>
      ))}
      {children}
    </div>
  );
}

function Arrow({ label, dir, disabled, onClick, onColor }: { label: string; dir: -1 | 1; disabled: boolean; onClick: () => void; onColor?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className={cx("touch-target flex h-8 w-8 items-center justify-center rounded text-base leading-none disabled:opacity-30", onColor ? "hover:bg-white/20" : "text-slate-600 hover:bg-slate-200")}>
      {dir < 0 ? "↑" : "↓"}
    </button>
  );
}

/** A closed row: what students will read, plus the coach's marks. Tap it to edit. */
function Row({ e, log, onOpen, move }: { e: Exercise; log: ((done: boolean | null) => void) | null; onOpen: () => void; move: { up: (() => void) | null; down: (() => void) | null } }) {
  const dose = doseText(e);
  return (
    <div className="flex items-start gap-1 py-1 pl-3 pr-1.5" data-testid="exercise-row">
      <button type="button" onClick={onOpen} className="touch-target min-w-0 flex-1 rounded py-1 text-left hover:bg-slate-50">
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className={cx("text-[15px] font-semibold leading-snug text-slate-900", e.done === false && "text-slate-500 line-through")}>{e.name || <span className="italic text-amber-800">No name yet</span>}</span>
          {dose ? <span className="text-sm font-bold tabular-nums text-gl-blue">{dose}</span> : null}
          {e.weapons.map((w) => (
            <WeaponTag key={w} weapon={w} />
          ))}
          {e.links.length ? <span className="text-xs font-semibold text-slate-600">▶ Video</span> : null}
          <span className="sr-only">Edit</span>
        </span>
        {e.repsNote ? <span className="block text-sm leading-snug text-slate-600">* {e.repsNote}</span> : null}
        {e.description ? <span className="line-clamp-2 text-sm leading-snug text-slate-600">{e.description}</span> : null}
        {e.privateNotes ? <span className="line-clamp-1 text-sm leading-snug text-slate-600">🔒 {e.privateNotes}</span> : null}
      </button>
      <span className="flex shrink-0 gap-0.5">
        {log ? (
          <span className="flex gap-0.5" role="group" aria-label={`What happened with ${e.name}`}>
            <LogButton on={e.done === true} label="Mark done" className={e.done === true ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-300 bg-white text-emerald-800 hover:bg-emerald-50"} onClick={() => log(e.done === true ? null : true)}>
              ✓
            </LogButton>
            <LogButton on={e.done === false} label="Mark skipped" className={e.done === false ? "border-slate-700 bg-slate-700 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"} onClick={() => log(e.done === false ? null : false)}>
              ✕
            </LogButton>
          </span>
        ) : (
          <>
            <Arrow label={`Move ${e.name} up`} dir={-1} disabled={!move.up} onClick={() => move.up?.()} />
            <Arrow label={`Move ${e.name} down`} dir={1} disabled={!move.down} onClick={() => move.down?.()} />
          </>
        )}
      </span>
    </div>
  );
}

function LogButton({ on, label, className, onClick, children }: { on: boolean; label: string; className: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} title={label} onClick={onClick} className={cx("touch-target flex h-8 w-8 items-center justify-center rounded border text-sm font-bold", className)}>
      {children}
    </button>
  );
}

/** Past practice: a quick way to record what actually happened. */
function LogBanner({ list, onRest }: { list: readonly Exercise[]; onRest: () => void }) {
  const done = list.filter((e) => e.done === true).length;
  const skipped = list.filter((e) => e.done === false).length;
  const open = list.length - done - skipped;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2" data-testid="log-banner">
      <p className="mr-auto text-sm text-slate-800">
        <strong>What did you get to?</strong> Tap ✓ or ✕ on each exercise ({done} done · {skipped} skipped · {open} not marked). Students don’t see this, and exercises you skipped don’t count in the theme totals.
      </p>
      <Button size="sm" onClick={onRest} disabled={open === 0}>
        Mark the rest done
      </Button>
    </div>
  );
}
