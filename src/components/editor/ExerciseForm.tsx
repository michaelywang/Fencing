"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { drillInputFromBlock, type LibraryDrill } from "@/lib/drills";
import { blockFromText, longerText, themePatch, whoPatch, type Exercise } from "@/lib/exercises";
import type { Block } from "@/lib/schemas";
import type { Suggestion } from "@/lib/suggest";
import { useCurriculum } from "@/components/CurriculumContext";
import { FiledUnder } from "@/components/curriculum/FiledUnder";
import { useToast } from "@/components/coach/CoachContext";
import { Button, cx } from "@/components/ui";
import { safeUrl } from "@/lib/text";
import { DoseFields, VideoField } from "./DoseFields";
import { TextArea } from "./fields";
import { NameField } from "./NameField";
import { WhoPicker } from "./WhoPicker";

/**
 * One exercise, opened for editing: name, sets, reps, what a rep is, a short
 * description and where it is filed. Enter moves on, and after the reps it
 * starts the next exercise.
 */
export function ExerciseForm({
  exercise: e,
  block,
  fresh,
  known,
  notes,
  skip,
  refocus,
  onChange,
  onNext,
  onClose,
  onDuplicate,
  onRemove,
  move,
}: {
  exercise: Exercise;
  /** The stored block behind it (older exercises can have several; this is the first). */
  block: Block;
  fresh: boolean;
  known: readonly Suggestion[];
  notes: readonly string[];
  skip: readonly string[];
  /** It was just filed somewhere else, so the row moved: put the cursor back in that field. */
  refocus: "theme" | "category" | null;
  onChange: (patch: Partial<Block>) => void;
  onNext: () => void;
  onClose: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  move: { up: (() => void) | null; down: (() => void) | null };
}) {
  const toast = useToast();
  const { curriculum, idx } = useCurriculum();
  const root = useRef<HTMLDivElement>(null);
  const setsRef = useRef<HTMLInputElement>(null);
  const themeRef = useRef<HTMLSelectElement>(null);
  const categoryRef = useRef<HTMLSelectElement>(null);
  const [more, setMore] = useState({ video: false, note: false });
  const [saving, setSaving] = useState<"busy" | "done" | null>(null);
  const longer = e.detailed ? longerText(block) : [];
  // The fields hold exactly what was typed (a space at the end too), so they read the stored text where it is already in the short form.
  const text = e.detailed || e.ids.length > 1 ? e : { name: block.title, description: block.summary, sets: block.sets, reps: block.reps, repsNote: block.repsNote };
  const named = Boolean(text.name.trim());
  const video = e.links[0]?.url ?? "";
  const showVideo = more.video || e.links.length > 0;
  const showNote = more.note || Boolean(e.privateNotes);
  const next = () => (named ? onNext() : root.current?.querySelector("input")?.focus());

  useEffect(() => {
    if (refocus) (refocus === "theme" ? themeRef : categoryRef).current?.focus();
    else if (!fresh) root.current?.focus({ preventScroll: true });
    root.current?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the row opens
  }, []);

  /** Fill in what is still empty from an exercise the team already has. */
  function pick(s: Suggestion) {
    onChange({
      title: s.name,
      ...(e.sets || e.reps || e.repsNote ? {} : { sets: s.sets, reps: s.reps, repsNote: s.repsNote }),
      ...(e.description ? {} : { summary: s.description }),
      ...(e.links.length ? {} : { links: s.links.map((l) => ({ ...l })) }),
      ...(e.weapons.length || !s.weapons.length ? {} : whoPatch(s.weapons)),
      ...(!e.category && s.themeId === e.theme.id ? { categoryId: s.categoryId } : {}),
      source: s.drill ? { drillId: s.drill.drillId, version: s.drill.version, copiedAt: new Date().toISOString(), title: s.name } : null,
    });
    setsRef.current?.focus();
  }

  async function saveToLibrary() {
    setSaving("busy");
    try {
      // What the form shows is what is saved, also for an exercise still stored in the longer format.
      const short = blockFromText({ ...e, links: e.links.filter((l) => safeUrl(l.url)), themeId: e.theme.id, categoryId: e.category?.id ?? null }, curriculum);
      const { drill } = await api<{ drill: LibraryDrill }>("/api/drills", { body: { drill: drillInputFromBlock(short) } });
      if (!e.detailed) onChange({ source: { drillId: drill.id, version: drill.version, copiedAt: new Date().toISOString(), title: drill.title } });
      setSaving("done");
      toast({ message: `“${drill.title}” is in the exercise library now.`, tone: "success" });
    } catch (err) {
      setSaving(null);
      toast({ message: err instanceof ApiError ? err.message : "Could not save to the library.", tone: "error" });
    }
  }
  const inLibrary = Boolean(block.source) || saving === "done";

  const small = "touch-target flex h-8 min-w-8 items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-35";

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="group"
      aria-label={named ? `Edit ${text.name.trim()}` : "New exercise"}
      className="space-y-2.5 bg-slate-50 px-2.5 py-2.5 outline-none"
      data-testid="exercise-form"
      onKeyDown={(ev) => {
        if (ev.key === "Escape" && !ev.defaultPrevented) {
          ev.stopPropagation();
          onClose();
        }
      }}
    >
      <NameField value={text.name} fresh={fresh} known={known} themeId={e.theme.id} skip={skip} onChange={(v) => onChange({ title: v })} onPick={pick} onEnter={() => (named ? setsRef.current?.focus() : onClose())} />
      <DoseFields value={text} notes={notes} setsRef={setsRef} onEnter={next} onChange={({ description, ...dose }) => onChange(description === undefined ? dose : { ...dose, summary: description })} />
      <FiledUnder themeRef={themeRef} categoryRef={categoryRef} themeId={e.theme.id} categoryId={e.category?.id ?? null} onChange={(v) => onChange(themePatch(idx.theme(v.themeId), v.categoryId, e.weapons))} />
      <div>
        <p className="mb-0.5 text-xs font-semibold text-slate-700">Who does it</p>
        <WhoPicker value={e.weapons} onChange={(w) => onChange(whoPatch(w))} />
      </div>
      {showVideo ? <VideoField value={video} invalid={Boolean(video) && !safeUrl(video)} onEnter={next} onChange={(url) => onChange({ links: url ? [{ label: e.links[0]?.label ?? "", url }, ...e.links.slice(1)] : e.links.slice(1) })} /> : null}
      {showNote ? <TextArea label="Note for coaches" priv rows={2} value={e.privateNotes ?? ""} onChange={(v) => onChange({ privateNotes: v })} placeholder="Students never see this." /> : null}
      {!showVideo || !showNote ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-gl-blue">
          {!showVideo ? (
            <button type="button" className="touch-target underline" onClick={() => setMore((m) => ({ ...m, video: true }))}>
              + Video link
            </button>
          ) : null}
          {!showNote ? (
            <button type="button" className="touch-target underline" onClick={() => setMore((m) => ({ ...m, note: true }))}>
              + Note for coaches
            </button>
          ) : null}
        </div>
      ) : null}
      {longer.length ? (
        <details className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm">
          <summary className="font-semibold text-slate-800">Written in the older, longer format</summary>
          <p className="mt-1 text-slate-700">Students see the short version above. When you change something here, only the short version is kept. The text below stays in History and in the practice log.</p>
          <dl className="mt-1.5 space-y-1.5">
            {longer.map((l) => (
              <div key={l.label}>
                <dt className="text-xs font-bold text-slate-600">{l.label}</dt>
                <dd className="whitespace-pre-wrap text-slate-800">{l.text}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2.5">
        <button type="button" className={small} aria-label="Move up" title="Move up" disabled={!move.up} onClick={() => move.up?.()}>
          ↑
        </button>
        <button type="button" className={small} aria-label="Move down" title="Move down" disabled={!move.down} onClick={() => move.down?.()}>
          ↓
        </button>
        <button type="button" className={small} disabled={!named} onClick={onDuplicate}>
          Duplicate
        </button>
        <button type="button" className={small} disabled={!named || saving === "busy" || inLibrary} title={inLibrary ? "Already in the exercise library" : "Keep it for other practices"} onClick={() => void saveToLibrary()}>
          {inLibrary ? "In library" : saving ? "Saving…" : "Save to library"}
        </button>
        <button type="button" className={cx(small, "border-red-300 text-red-700 hover:bg-red-50")} onClick={onRemove}>
          Remove
        </button>
        <span className="ml-auto flex gap-1.5">
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
          <Button size="sm" variant="primary" disabled={!named} onClick={onNext}>
            + Next exercise
          </Button>
        </span>
      </div>
    </div>
  );
}
