"use client";

import { useRef } from "react";
import type { DrillDetails } from "@/lib/schemas";
import type { Weapon } from "@/lib/weapons";
import { DIAGRAM_SNIPPETS, doseLabel } from "@/lib/drillText";
import { ThemePicker } from "@/components/curriculum/ThemePicker";
import { ImageField } from "@/components/media/ImageField";
import { cx, inputClass } from "@/components/ui";
import { CommaField, LinesField, TextArea, TextField } from "./fields";
import { Button } from "@/components/ui";

type Core = Pick<DrillDetails, "summary" | "sets" | "reps" | "work" | "rest" | "steps" | "cues" | "diagram" | "imageId" | "themeId" | "categoryId">;

/**
 * The few fields that describe a drill at a glance — theme, dose (sets × reps),
 * one-line summary, steps, cues, and a drawing — shared by the drill library
 * and the practice editor. Everything else lives under "More details".
 */
export function DrillEssentials({
  value,
  onChange,
  lanes,
  title,
  category,
}: {
  value: Core;
  onChange: (patch: Partial<DrillDetails>) => void;
  lanes: readonly Weapon[] | "shared";
  /** Used to suggest a theme. */
  title: string;
  category?: string;
}) {
  const dose = doseLabel(value);
  return (
    <div className="space-y-3">
      <ThemePicker
        lanes={lanes}
        themeId={value.themeId}
        categoryId={value.categoryId}
        onChange={(v) => onChange(v)}
        suggestFrom={{ scope: lanes === "shared" ? "shared" : "weapon", weapons: lanes === "shared" ? [] : lanes, title, category, summary: value.summary, steps: value.steps, cues: value.cues }}
      />
      <fieldset className="rounded-md border border-slate-200 px-2 pb-2 pt-1">
        <legend className="px-1 text-xs font-semibold text-slate-700">
          Dose {dose ? <span className="ml-1 rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-white">{dose}</span> : <span className="font-normal text-slate-500">(like a workout: 3 × 5 each side)</span>}
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <TextField label="Sets" value={value.sets} onChange={(v) => onChange({ sets: v })} placeholder="3" />
          <TextField label="Reps" value={value.reps} onChange={(v) => onChange({ reps: v })} placeholder="5 each side" />
          <TextField label="Work" value={value.work} onChange={(v) => onChange({ work: v })} placeholder="30 s" />
          <TextField label="Rest" value={value.rest} onChange={(v) => onChange({ rest: v })} placeholder="15 s" />
        </div>
      </fieldset>
      <TextField label="In one line" value={value.summary} onChange={(v) => onChange({ summary: v })} placeholder="e.g. Feint 4, disengage, finish 3 on the march" hint="(shown first, in bold)" />
      <LinesField label="How" value={value.steps} onChange={(v) => onChange({ steps: v })} rows={3} hint="(one short step per line — shown as bullets)" />
      <LinesField label="Cues" value={value.cues} onChange={(v) => onChange({ cues: v })} rows={2} hint="(2–4 words each — shown as chips)" />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
        <DiagramField value={value.diagram} onChange={(v) => onChange({ diagram: v })} />
        <ImageField imageId={value.imageId} onChange={(imageId) => onChange({ imageId })} />
      </div>
    </div>
  );
}

/** ASCII drawing box (monospace, keeps spaces) with a few starter templates. */
export function DiagramField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function insert(text: string) {
    const el = ref.current;
    if (!el) return onChange(value ? `${value}\n${text}` : text);
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const glue = before && !before.endsWith("\n") ? "\n" : "";
    onChange(`${before}${glue}${text}${value.slice(end)}`);
  }
  return (
    <div className="min-w-0">
      <div className="mb-0.5 flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs font-semibold text-slate-700">Drawing</span>
        {DIAGRAM_SNIPPETS.map((s) => (
          <button key={s.label} type="button" className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50" onClick={() => insert(s.text)}>
            + {s.label}
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        className={cx(inputClass, "min-h-[6.5rem] whitespace-pre font-mono text-[13px] leading-[1.25]")}
        wrap="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={"Draw with text, e.g.\n   o/    \\o\n  /|  >  |\\\n  / \\    / \\"}
        aria-label="Drawing (text diagram)"
      />
    </div>
  );
}

/** The long-form fields from the original drill format, folded away by default. */
export function DrillMoreDetails({ value, onChange, open }: { value: DrillDetails; onChange: (patch: Partial<DrillDetails>) => void; open?: boolean }) {
  const has = Boolean(value.objective || value.setup || value.partnerRoles || value.rotation || value.successCriteria || value.equipment.length || value.links.length || Object.values(value.variations).some(Boolean));
  return (
    <details className="rounded-md border border-slate-200 bg-white px-2 py-1" open={open ?? false}>
      <summary className="py-1 text-sm font-semibold text-gl-blue">
        More details{has ? " (has content)" : ""}: objective, setup, partners, variations, links
      </summary>
      <div className="space-y-2 pb-2 pt-1">
        <TextArea label="Objective" rows={2} value={value.objective} onChange={(v) => onChange({ objective: v })} />
        <TextArea label="Setup" rows={2} value={value.setup} onChange={(v) => onChange({ setup: v })} />
        <CommaField label="Equipment" value={value.equipment} onChange={(v) => onChange({ equipment: v })} />
        <div className="grid gap-2 sm:grid-cols-2">
          <TextArea label="Partner roles" rows={2} value={value.partnerRoles} onChange={(v) => onChange({ partnerRoles: v })} />
          <TextArea label="Rotation" rows={2} value={value.rotation} onChange={(v) => onChange({ rotation: v })} />
        </div>
        <TextArea label="Success looks like" rows={2} value={value.successCriteria} onChange={(v) => onChange({ successCriteria: v })} />
        <div className="grid gap-2 sm:grid-cols-2">
          {(["beginner", "experienced", "easier", "harder"] as const).map((k) => (
            <TextArea key={k} label={`${k[0].toUpperCase()}${k.slice(1)} version`} rows={2} value={value.variations[k]} onChange={(v) => onChange({ variations: { ...value.variations, [k]: v } })} />
          ))}
        </div>
        <LinksEditor links={value.links} onChange={(links) => onChange({ links })} />
      </div>
    </details>
  );
}

export function LinksEditor({ links, onChange }: { links: Array<{ label: string; url: string }>; onChange: (v: Array<{ label: string; url: string }>) => void }) {
  return (
    <fieldset className="rounded-md border border-slate-200 px-2 py-1.5">
      <legend className="px-1 text-xs font-semibold text-slate-700">Video / reference links (YouTube or websites)</legend>
      <div className="space-y-1.5">
        {links.map((l, i) => (
          <div key={i} className="flex flex-wrap gap-1.5">
            <input aria-label="Link label" className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm" placeholder="Label" value={l.label} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input aria-label="Link URL" className="min-w-0 flex-[2] rounded-md border border-slate-300 px-2 py-1 text-sm" placeholder="https://…" inputMode="url" value={l.url} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
            <Button size="sm" variant="ghost" aria-label="Remove link" onClick={() => onChange(links.filter((_, j) => j !== i))}>
              ✕
            </Button>
          </div>
        ))}
        <Button size="sm" variant="ghost" className="text-gl-blue" onClick={() => onChange([...links, { label: "", url: "" }])}>
          + Add link
        </Button>
      </div>
    </fieldset>
  );
}
