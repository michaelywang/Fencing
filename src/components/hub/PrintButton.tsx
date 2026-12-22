"use client";

import { hubButtonClass } from "./bits";

export function PrintButton({ children }: { children: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={hubButtonClass("outline")}>
      {children}
    </button>
  );
}
