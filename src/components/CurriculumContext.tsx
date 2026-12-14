"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { indexCurriculum, type Curriculum, type CurriculumIndex } from "@/lib/curriculum";

const Ctx = createContext<Curriculum>({ themes: [] });

/** Makes the curriculum (themes, categories, colors) available to plan views and editors. */
export function CurriculumProvider({ value, children }: { value: Curriculum; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCurriculum(): { curriculum: Curriculum; idx: CurriculumIndex } {
  const curriculum = useContext(Ctx);
  const idx = useMemo(() => indexCurriculum(curriculum), [curriculum]);
  return { curriculum, idx };
}
