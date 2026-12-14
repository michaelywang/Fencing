"use client";

import { useCurriculum } from "@/components/CurriculumContext";
import { cx } from "@/components/ui";

/** A small colored square marking a drill's curriculum theme (name on hover / for screen readers). */
export function ThemeDot({ themeId, categoryId, className }: { themeId?: string | null; categoryId?: string | null; className?: string }) {
  const { idx } = useCurriculum();
  const th = idx.theme(themeId);
  if (!th) return null;
  const cat = idx.category(categoryId);
  const label = cat ? `${th.name} › ${cat.name}` : th.name;
  return (
    <span className={cx("mr-1 inline-block h-2.5 w-2.5 shrink-0 rounded-[3px] align-[-1px]", className)} style={{ background: th.color }} title={label}>
      <span className="sr-only">Theme: {label}. </span>
    </span>
  );
}

/** Pill with the theme (and category) name in the theme color. */
export function ThemeChip({ themeId, categoryId, size = "sm", className }: { themeId?: string | null; categoryId?: string | null; size?: "xs" | "sm"; className?: string }) {
  const { idx } = useCurriculum();
  const th = idx.theme(themeId);
  if (!th) return null;
  const cat = idx.category(categoryId);
  return (
    <span
      className={cx("inline-flex max-w-full items-center gap-1 rounded-full border font-semibold leading-tight", size === "xs" ? "px-1.5 py-0 text-[10px]" : "px-2 py-0.5 text-[11px]", className)}
      style={{ borderColor: th.color, color: th.color, background: `color-mix(in srgb, ${th.color} 8%, white)` }}
      title={th.description || undefined}
    >
      <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: th.color }} aria-hidden />
      <span className="truncate">
        {th.name}
        {cat ? <span className="font-normal"> › {cat.name}</span> : null}
      </span>
    </span>
  );
}
