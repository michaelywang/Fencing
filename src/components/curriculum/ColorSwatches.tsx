"use client";

import { cx } from "@/components/ui";

/** Ready-made colors, plus any other one. */
export function ColorSwatches({ label, value, onChange, options }: { label: string; value: string; onChange: (hex: string) => void; options: readonly string[] }) {
  const listed = options.some((c) => c === value.toLowerCase());
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-semibold text-slate-700">{label}</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {options.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={`Color ${i + 1}`}
            aria-pressed={value.toLowerCase() === c}
            onClick={() => onChange(c)}
            className={cx("touch-target flex h-8 w-8 items-center justify-center rounded-md text-sm font-bold text-white", value.toLowerCase() === c && "ring-2 ring-slate-900 ring-offset-2")}
            style={{ background: c }}
          >
            {value.toLowerCase() === c ? "✓" : ""}
          </button>
        ))}
        <label className={cx("ml-1 flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-semibold text-slate-700", listed ? "border-slate-300" : "border-slate-900")}>
          Other
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0" />
        </label>
      </div>
    </fieldset>
  );
}
