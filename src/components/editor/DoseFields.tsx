"use client";

import { useId, type KeyboardEvent, type Ref } from "react";
import { cx, inputClass } from "@/components/ui";
import { FieldLabel } from "./fields";

/** Footnotes coaches reach for most. */
export const REP_NOTES = ["1 rep = one width of the gym", "1 rep = one width of the gym, once for each partner", "1 rep = there and back", "on each side", "for each partner, then switch"];

export interface DoseText {
  description: string;
  sets: string;
  reps: string;
  repsNote: string;
}

/**
 * Sets, reps, what one rep is, and a short description. The practice editor,
 * the exercise library and the Injury Care pages all use these fields.
 */
export function DoseFields({
  value,
  onChange,
  onEnter,
  notes = REP_NOTES,
  setsRef,
  repsRef,
}: {
  value: DoseText;
  onChange: (patch: Partial<DoseText>) => void;
  /** Enter in a field after the sets. Without it, Enter does nothing special. */
  onEnter?: () => void;
  /** Footnotes to offer. */
  notes?: readonly string[];
  setsRef?: Ref<HTMLInputElement>;
  repsRef?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const enter = (go: () => void) => (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !onEnter) return;
    e.preventDefault();
    go();
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <div className="w-20 shrink-0">
          <FieldLabel htmlFor={`${id}-sets`}>Sets</FieldLabel>
          <input id={`${id}-sets`} ref={setsRef} className={inputClass} value={value.sets} placeholder="3" enterKeyHint="next" autoComplete="off" onChange={(e) => onChange({ sets: e.target.value })} onKeyDown={enter(() => document.getElementById(`${id}-reps`)?.focus())} />
        </div>
        <div className="w-28 shrink-0">
          <FieldLabel htmlFor={`${id}-reps`}>Reps</FieldLabel>
          <input id={`${id}-reps`} ref={repsRef} className={inputClass} value={value.reps} placeholder="10" enterKeyHint="next" autoComplete="off" onChange={(e) => onChange({ reps: e.target.value })} onKeyDown={enter(() => onEnter?.())} />
        </div>
        <div className="min-w-[13rem] flex-1">
          <FieldLabel htmlFor={`${id}-note`} hint="(footnote, optional)">
            What is one rep?
          </FieldLabel>
          <input id={`${id}-note`} list={`${id}-notes`} className={inputClass} value={value.repsNote} placeholder="e.g. one width of the gym, once for each partner" autoComplete="off" onChange={(e) => onChange({ repsNote: e.target.value })} onKeyDown={enter(() => onEnter?.())} />
          <datalist id={`${id}-notes`}>
            {notes.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </div>
      </div>
      <div>
        <FieldLabel htmlFor={`${id}-how`} hint="(optional)">
          Short description
        </FieldLabel>
        <textarea id={`${id}-how`} rows={1} className={cx(inputClass, "field-sizing-content min-h-9 resize-none leading-snug")} value={value.description} placeholder="One line is enough. You show the rest at practice." onChange={(e) => onChange({ description: e.target.value })} onKeyDown={enter(() => onEnter?.())} />
      </div>
    </>
  );
}

/** One optional link to a video. */
export function VideoField({ value, onChange, onEnter, invalid }: { value: string; onChange: (url: string) => void; onEnter?: () => void; invalid?: boolean }) {
  const id = useId();
  return (
    <div>
      <FieldLabel htmlFor={id} hint="(YouTube or any website)">
        Video link
      </FieldLabel>
      <input
        id={id}
        inputMode="url"
        className={inputClass}
        value={value}
        placeholder="https://…"
        autoComplete="off"
        onChange={(e) => onChange(e.target.value.trim())}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing || !onEnter) return;
          e.preventDefault();
          onEnter();
        }}
      />
      {invalid ? <p className="mt-0.5 text-xs text-amber-900">This isn’t a full web address yet, so it isn’t saved.</p> : null}
    </div>
  );
}
