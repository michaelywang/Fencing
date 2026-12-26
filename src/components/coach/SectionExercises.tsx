"use client";

import { useId, useState } from "react";
import { DoseFields, VideoField } from "@/components/editor/DoseFields";
import { FieldLabel } from "@/components/editor/fields";
import { Button, inputClass } from "@/components/ui";
import { doseText } from "@/lib/exercises";
import { MAX_EXERCISES, type SectionExercise } from "@/lib/hub/pages";
import { blankExercise } from "./sectionDraft";

const NOTES = ["on each leg", "on each side", "on each arm", "each way", "hold each one for 5 seconds", "1 rep = one width of the gym"];

/** The exercises of an Injury Care section. One row is open at a time; the rest show their sets and reps. */
export function SectionExercises({ list, onChange, errors }: { list: SectionExercise[]; onChange: (l: SectionExercise[]) => void; errors: Record<string, string> }) {
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);
  const set = (i: number, patch: Partial<SectionExercise>) => onChange(list.map((e, n) => (n === i ? { ...e, ...patch } : e)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
    setOpen((o) => (o === i ? i + by : o === i + by ? i : o));
  };
  const groups = [...new Set(list.map((e) => e.group.trim()).filter(Boolean))];
  return (
    <fieldset className="space-y-2" data-testid="section-exercises">
      <legend className="text-sm font-semibold text-slate-900">Exercises</legend>
      <datalist id={`${id}-groups`}>
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <ol className="space-y-1.5">
        {list.map((e, i) => {
          const issue = Object.entries(errors).find(([k]) => k.startsWith(`exercises.${i}.`))?.[1];
          const shown = open === i || Boolean(issue);
          const name = e.name.trim() || "New exercise";
          return (
            <li key={i}>
              {e.group.trim() && e.group.trim() !== list[i - 1]?.group.trim() ? <p className="pb-1 pt-2 text-sm font-bold text-slate-900">{e.group}</p> : null}
              <div className="rounded-md border border-slate-200 bg-slate-50">
                <div className="flex items-center gap-0.5 p-1">
                  <Button size="sm" variant="ghost" disabled={i === 0} aria-label={`Move ${name} up`} onClick={() => move(i, -1)}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" disabled={i === list.length - 1} aria-label={`Move ${name} down`} onClick={() => move(i, 1)}>
                    ↓
                  </Button>
                  <button type="button" aria-expanded={shown} onClick={() => setOpen(open === i ? null : i)} className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 rounded px-2 text-left hover:bg-slate-100">
                    <span className="text-base font-semibold text-slate-900">{name}</span>
                    <span className="text-sm text-slate-600">{[doseText(e), e.repsNote].filter(Boolean).join(", ")}</span>
                  </button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${name}`}
                    onClick={() => {
                      onChange(list.filter((_, n) => n !== i));
                      setOpen(null);
                    }}
                  >
                    Remove
                  </Button>
                </div>
                {shown ? (
                  <div className="space-y-2 border-t border-slate-200 p-3">
                    <div>
                      <FieldLabel htmlFor={`${id}-name-${i}`}>Exercise</FieldLabel>
                      <input id={`${id}-name-${i}`} autoFocus={!e.name} maxLength={120} className={inputClass} aria-invalid={issue ? true : undefined} value={e.name} onChange={(ev) => set(i, { name: ev.target.value })} />
                      {issue ? <p className="mt-0.5 text-sm font-semibold text-red-800">{issue}</p> : null}
                    </div>
                    <DoseFields value={e} notes={NOTES} onChange={(patch) => set(i, patch)} />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <FieldLabel htmlFor={`${id}-group-${i}`} hint="(optional)">
                          Heading above it
                        </FieldLabel>
                        <input id={`${id}-group-${i}`} list={`${id}-groups`} maxLength={80} className={inputClass} placeholder="e.g. Step 1: The first days" value={e.group} onChange={(ev) => set(i, { group: ev.target.value })} />
                      </div>
                      <VideoField value={e.video} onChange={(video) => set(i, { video })} />
                    </div>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {list.length < MAX_EXERCISES ? (
        <Button
          size="sm"
          onClick={() => {
            onChange([...list, blankExercise(list.at(-1)?.group)]);
            setOpen(list.length);
          }}
        >
          + Add an exercise
        </Button>
      ) : null}
    </fieldset>
  );
}
