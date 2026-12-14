import type { EventDoc } from "./schemas";
import type { EventKind, PublicationState } from "./constants";
import { minutesBetween } from "./dates";

/**
 * Cancel-and-shift: when a practice is canceled, the plans of the following
 * practices can move forward one practice each, up to a chosen end date
 * (by default the day before the next competition). One plan has to go
 * because there is one practice fewer; the coach picks which.
 *
 * What moves with a plan: the fields below. What stays with the day: date,
 * times, place, who leads, the announcement, private notes, logs, anchor flag.
 */
export const PLAN_FIELDS = ["kind", "title", "theme", "intensity", "targetMinutes", "objectives", "equipment", "weaponSummaries", "levelNotes", "links", "blocks"] as const;
export type PlanField = (typeof PLAN_FIELDS)[number];
export type PlanContent = Pick<EventDoc, PlanField>;

export function planOf(doc: EventDoc): PlanContent {
  const out = {} as Record<PlanField, unknown>;
  for (const f of PLAN_FIELDS) out[f] = doc[f];
  return out as PlanContent;
}

/** A day with no plan (what the canceled day keeps after its plan moves on). */
export function emptyPlan(doc: EventDoc): PlanContent {
  return {
    kind: doc.kind,
    title: "",
    theme: "",
    intensity: null,
    targetMinutes: doc.targetMinutes,
    objectives: [],
    equipment: [],
    weaponSummaries: { foil: "", epee: "", saber: "" },
    levelNotes: { beginner: "", experienced: "" },
    links: [],
    blocks: [],
  };
}

/** Put a plan on a day. Per-day logs ("done") never travel with a plan. */
export function withPlan(doc: EventDoc, plan: PlanContent): EventDoc {
  return { ...doc, ...plan, blocks: plan.blocks.map((b) => ({ ...b, done: null })) };
}

export interface ShiftStep {
  rowId: string;
  /** Row whose plan arrives here; null = the plan is cleared (the canceled day). */
  from: string | null;
}

/**
 * chain[0] is the canceled day, chain[1..] the practices that can take a plan.
 * Dropping the plan at chain[drop] moves plans 0..drop-1 forward one step each;
 * plans after it stay where they are. drop = 0 means "don't shift".
 */
export function shiftSteps(chain: readonly string[], drop: number): ShiftStep[] {
  const k = Math.min(Math.max(0, Math.trunc(drop)), chain.length - 1);
  if (k <= 0) return [];
  const steps: ShiftStep[] = [{ rowId: chain[0], from: null }];
  for (let i = 1; i <= k; i++) steps.push({ rowId: chain[i], from: chain[i - 1] });
  return steps;
}

const PRE_COMPETITION = /\bpre[-\s]?(meet|match|tournament|competition|comp|bout|bouting)\b/i;

/** Days that look like they belong where they are (pre-meet bouting etc.) are suggested as anchors. */
export function looksLikeAnchor(doc: { title: string; theme: string }): boolean {
  return PRE_COMPETITION.test(doc.title) || PRE_COMPETITION.test(doc.theme);
}

/** How long a plan runs, in minutes (from its blocks, else its target length). */
export function planMinutes(plan: { blocks: ReadonlyArray<{ start: number; duration: number }>; targetMinutes: number }): number {
  const end = plan.blocks.reduce((m, b) => Math.max(m, b.start + b.duration), 0);
  return end || plan.targetMinutes;
}

/** Scheduled length of a day, when both times are set. */
export function dayMinutes(day: { startTime: string | null; endTime: string | null }): number | null {
  if (!day.startTime || !day.endTime) return null;
  const m = minutesBetween(day.startTime, day.endTime);
  return m > 0 ? m : null;
}

export const SHIFT_MAX_DAYS = 60;
export const SHIFT_MAX_PRACTICES = 20;

// ---------------------------------------------------------------------------
// Preview / result shapes (shared by the API and the dialog)
// ---------------------------------------------------------------------------
export interface PlanBrief {
  title: string;
  theme: string;
  kind: EventKind;
  drills: number;
  minutes: number;
  /** Drill counts per curriculum theme id (unfiled drills are not listed). */
  themes: Array<{ themeId: string; count: number }>;
}

export interface ShiftDay {
  rowId: string;
  version: number;
  date: string;
  startTime: string | null;
  endTime: string | null;
  /** Scheduled length of the day, when both times are set. */
  dayMinutes: number | null;
  anchor: boolean;
  /** Looks like a pre-competition day (suggested as an anchor). */
  suggested: boolean;
  /** Has a practice log (done/skipped drills or completed notes): it happened, so it never moves. */
  logged: boolean;
  /** Stays in place for this shift. */
  kept: boolean;
  live: boolean;
  publication: PublicationState;
  plan: PlanBrief;
}

export interface ShiftPreview {
  canceled: ShiftDay & { reason: string };
  nextCompetition: { date: string; title: string; kind: EventKind } | null;
  until: string;
  defaultUntil: string;
  maxUntil: string;
  today: string;
  /** Practices after the canceled day up to `until` (kept ones included, marked). */
  days: ShiftDay[];
  /** Canceled day first, then the practices that can take a plan, in order. */
  chain: string[];
  truncated: boolean;
}

export interface ShiftResult {
  canceledRowId: string;
  moved: number;
  droppedRowId: string | null;
  published: number;
  /** Where the canceled day's plan went. */
  movedTo: string | null;
}
