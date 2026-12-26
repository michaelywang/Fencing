"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatMonthDay } from "@/lib/dates";
import { doseText } from "@/lib/exercises";
import { searchKnown, type Suggestion } from "@/lib/suggest";
import { ThemeDot } from "@/components/curriculum/ThemeDot";
import { cx, inputClass } from "@/components/ui";

const source = (s: Suggestion) => ("date" in s.from ? formatMonthDay(s.from.date) : s.from.place === "library" ? "Library" : s.from.area);

/**
 * The exercise name. While typing it offers exercises the team already has;
 * picking one also fills in its sets, reps and description.
 */
export function NameField({
  value,
  onChange,
  onPick,
  onEnter,
  known,
  themeId,
  skip,
  fresh,
  label = "Exercise",
}: {
  value: string;
  onChange: (v: string) => void;
  onPick: (s: Suggestion) => void;
  /** Enter with nothing highlighted: go on to the next field. */
  onEnter: () => void;
  known: readonly Suggestion[];
  /** Exercises of this theme are offered first. */
  themeId: string | null;
  /** Names already in the practice. */
  skip?: readonly string[];
  /** A new row: take the cursor, and offer the theme's exercises before anything is typed. */
  fresh?: boolean;
  label?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = useMemo(() => (open ? searchKnown(known, value, { themeId, skip, max: value.trim() ? 7 : 5 }) : []), [open, known, value, themeId, skip]);
  const showing = open && matches.length > 0;

  useEffect(() => {
    if (!fresh) return;
    ref.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the row first appears
  }, []);

  function pick(s: Suggestion) {
    onPick(s);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-0.5 block text-xs font-semibold text-slate-700">
        {label}
      </label>
      <input
        id={id}
        ref={ref}
        role="combobox"
        aria-expanded={showing}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={showing && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        enterKeyHint="next"
        className={cx(inputClass, "text-base font-semibold sm:text-base")}
        value={value}
        placeholder="e.g. Advance lunge"
        onFocus={() => fresh && !value && setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "ArrowDown" && matches.length) {
            e.preventDefault();
            setActive((a) => (a + 1) % matches.length);
          } else if (e.key === "ArrowUp" && matches.length) {
            e.preventDefault();
            setActive((a) => (a <= 0 ? matches.length - 1 : a - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (showing && active >= 0) pick(matches[active]);
            else {
              setOpen(false);
              onEnter();
            }
          } else if (e.key === "Escape" && showing) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      <ul id={`${id}-list`} role="listbox" aria-label="Exercises you already have" className={cx("absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-300 bg-white py-1 shadow-xl", !showing && "hidden")}>
        {matches.map((s, i) => {
          const dose = doseText(s);
          return (
            <li
              key={s.name}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Keep the cursor in the field, so the list doesn't close before the tap lands.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => pick(s)}
              className={cx("cursor-pointer px-2.5 py-1.5 text-sm", i === active ? "bg-gl-blue-soft" : "hover:bg-slate-50")}
            >
              <span className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1">
                  <ThemeDot themeId={s.themeId} categoryId={s.categoryId} />
                  <span className="font-semibold text-slate-900">{s.name}</span>
                  {dose ? <span className="ml-1.5 tabular-nums text-slate-600">{dose}</span> : null}
                </span>
                <span className="shrink-0 text-xs text-slate-500">{source(s)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
