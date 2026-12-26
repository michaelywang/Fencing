"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { indexCurriculum, type Curriculum, type CurriculumIndex } from "@/lib/curriculum";

const Ctx = createContext<{ curriculum: Curriculum; replace: (c: Curriculum) => void }>({ curriculum: { themes: [] }, replace: () => {} });

/** Makes the curriculum (themes, subcategories, colors) available to plan views and editors. */
export function CurriculumProvider({ value, children }: { value: Curriculum; children: ReactNode }) {
  // A theme added while planning shows up right away; the next page load brings its own copy.
  const [newer, setNewer] = useState<{ than: Curriculum; curriculum: Curriculum } | null>(null);
  const curriculum = newer?.than === value ? newer.curriculum : value;
  const ctx = useMemo(() => ({ curriculum, replace: (c: Curriculum) => setNewer({ than: value, curriculum: c }) }), [curriculum, value]);
  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;
}

export function useCurriculum(): { curriculum: Curriculum; idx: CurriculumIndex; replace: (c: Curriculum) => void } {
  const { curriculum, replace } = useContext(Ctx);
  const idx = useMemo(() => indexCurriculum(curriculum), [curriculum]);
  return { curriculum, idx, replace };
}
