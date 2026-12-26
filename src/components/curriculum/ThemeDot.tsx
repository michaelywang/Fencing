"use client";

import { useCurriculum } from "@/components/CurriculumContext";
import { cx } from "@/components/ui";

/** A small square in the color of an exercise's theme (name on hover and for screen readers). */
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
