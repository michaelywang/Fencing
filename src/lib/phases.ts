/**
 * Season "phases" are now only used for breaks and closures (winter recess,
 * holidays, facility closures). Older focus phases ("Reliable first action", …)
 * are kept in the database but no longer shown: curriculum themes replaced them.
 */
const BREAK_NAME = /recess|break|holiday|vacation|no practice|no school|closed|closure|day off|snow/i;

export type PhaseKind = "break" | "focus";

export function inferPhaseKind(name: string): PhaseKind {
  return BREAK_NAME.test(name) ? "break" : "focus";
}

export function isBreakPhase(p: { name: string; kind?: string | null }): boolean {
  return p.kind === "break" || BREAK_NAME.test(p.name);
}
