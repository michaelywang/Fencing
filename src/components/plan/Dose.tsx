import { CHIP_MAX, doseParts } from "@/lib/drillText";
import { cx } from "@/components/ui";

type DoseInput = { sets?: string; reps?: string; work?: string; rest?: string };

/** The bold count chip ("3 × 5 each side") when it is short; otherwise nothing. */
export function DoseChip({ b, className }: { b: DoseInput; className?: string }) {
  const { main } = doseParts(b);
  if (!main || main.length > CHIP_MAX) return null;
  return <span className={cx("inline-block whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 align-middle text-[11px] font-bold text-white", className)}>{main}</span>;
}

/**
 * Everything the chip did not show: a long count and/or the work/rest timing,
 * as quiet text (never a heavy multi-line box).
 */
export function DoseDetail({ b, className, clamp }: { b: DoseInput; className?: string; clamp?: boolean }) {
  const { main, timing } = doseParts(b);
  const text = [main.length > CHIP_MAX ? main : "", timing].filter(Boolean).join(" · ");
  if (!text) return null;
  return (
    <span className={cx("text-xs font-semibold text-slate-700", clamp ? "line-clamp-1" : "block", className)} title={clamp ? text : undefined}>
      <span aria-hidden>⏱ </span>
      {text}
    </span>
  );
}
