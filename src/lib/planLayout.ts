/**
 * Turns a practice's blocks into the student-facing layout: a sequence of
 * "together" blocks (everyone, or every squad doing the same drill) and
 * "squad windows" where the weapon squads run their own drills in parallel.
 * Pure and client-safe (used by the practice page and unit tests).
 */
import { WEAPONS, type Weapon } from "./weapons";

export interface LayoutBlock {
  id: string;
  scope: "shared" | "weapon";
  weapons: readonly Weapon[];
  start: number;
  duration: number;
  title: string;
  category: string;
  allowOverlap?: boolean;
}

export type Merged<B extends LayoutBlock> = B & {
  /** Weapons this (possibly merged) drill is for, in the current view. */
  lanes: Weapon[];
  /** Ids of identical parallel copies folded into this one. */
  mergedIds: string[];
};

export interface TogetherItem<B extends LayoutBlock> {
  type: "together";
  key: string;
  start: number;
  end: number;
  block: Merged<B>;
  /** "everyone" = shared block; "squads" = same drill for every visible squad. */
  who: "everyone" | "squads";
  alongside: Array<Merged<B>>;
}

export interface SquadItem<B extends LayoutBlock> {
  type: "squads";
  key: string;
  start: number;
  end: number;
  lanes: Array<{ weapon: Weapon; blocks: Array<Merged<B>> }>;
  alongside: Array<Merged<B>>;
}

export type PlanItem<B extends LayoutBlock> = TogetherItem<B> | SquadItem<B>;

const end = (b: { start: number; duration: number }) => b.start + b.duration;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * @param lanes the weapons being viewed (all three, or the reader's weapon)
 */
export function layoutPlan<B extends LayoutBlock>(blocks: readonly B[], lanes: readonly Weapon[] = WEAPONS): Array<PlanItem<B>> {
  const visible = blocks.filter((b) => b.duration > 0 && (b.scope === "shared" || b.weapons.some((w) => lanes.includes(w))));

  // 1) fold identical parallel copies (same drill, same time, one per squad) into one
  const merged: Array<Merged<B>> = [];
  const byKey = new Map<string, Merged<B>>();
  for (const b of [...visible].sort((x, y) => x.start - y.start || x.id.localeCompare(y.id))) {
    const lanesOf = b.scope === "shared" ? [...lanes] : b.weapons.filter((w) => lanes.includes(w));
    if (b.scope === "weapon" && !b.allowOverlap) {
      const key = `${b.start}|${b.duration}|${b.category}|${norm(b.title)}`;
      const prev = byKey.get(key);
      if (prev && norm(b.title)) {
        for (const w of lanesOf) if (!prev.lanes.includes(w)) prev.lanes.push(w);
        prev.lanes.sort((a, c) => WEAPONS.indexOf(a) - WEAPONS.indexOf(c));
        prev.mergedIds.push(b.id);
        continue;
      }
      const m = { ...b, lanes: [...lanesOf], mergedIds: [] } as Merged<B>;
      byKey.set(key, m);
      merged.push(m);
      continue;
    }
    merged.push({ ...b, lanes: [...lanesOf], mergedIds: [] } as Merged<B>);
  }

  const items: Array<PlanItem<B>> = [];
  const alongside: Array<Merged<B>> = [];
  const squadBlocks: Array<Merged<B>> = [];
  for (const m of merged) {
    if (m.allowOverlap) alongside.push(m);
    else if (m.scope === "shared") items.push({ type: "together", key: `t-${m.id}`, start: m.start, end: end(m), block: m, who: "everyone", alongside: [] });
    else if (lanes.length > 1 && lanes.every((w) => m.lanes.includes(w))) items.push({ type: "together", key: `t-${m.id}`, start: m.start, end: end(m), block: m, who: "squads", alongside: [] });
    else squadBlocks.push(m);
  }

  // 2) squad windows: runs of parallel weapon drills that overlap or touch
  squadBlocks.sort((a, b) => a.start - b.start || end(a) - end(b));
  let cur: SquadItem<B> | null = null;
  for (const b of squadBlocks) {
    if (!cur || b.start > cur.end) {
      cur = { type: "squads", key: `s-${b.id}`, start: b.start, end: end(b), lanes: lanes.map((w) => ({ weapon: w, blocks: [] })), alongside: [] };
      items.push(cur);
    }
    cur.end = Math.max(cur.end, end(b));
    for (const lane of cur.lanes) if (b.lanes.includes(lane.weapon)) lane.blocks.push(b);
  }

  items.sort((a, b) => a.start - b.start || (a.type === "together" ? -1 : 1));

  // 3) "runs alongside" blocks (e.g. individual lessons during bouting) join the item they overlap
  for (const a of alongside) {
    const host = items.find((it) => it.start < end(a) && it.end > a.start) ?? null;
    if (host) host.alongside.push(a);
    else items.push({ type: "together", key: `t-${a.id}`, start: a.start, end: end(a), block: a, who: a.scope === "shared" ? "everyone" : "squads", alongside: [] });
  }
  items.sort((a, b) => a.start - b.start || (a.type === "together" ? -1 : 1));
  return items;
}

/** Background, accent and ink colors for each block type (soft pastels; no heavy yellow). */
export const BLOCK_TYPE_STYLE: Record<string, { bg: string; accent: string; ink: string; label: string }> = {
  warmup: { bg: "#fdeee4", accent: "#c2571a", ink: "#7a3410", label: "Warm-up" },
  footwork: { bg: "#e3f1fb", accent: "#1d6fa5", ink: "#0c4a6e", label: "Footwork" },
  technical: { bg: "#eeebfb", accent: "#5b47c4", ink: "#3b2a87", label: "Technical" },
  tactical: { bg: "#e7ebfb", accent: "#3f51b5", ink: "#283583", label: "Tactical" },
  bouting: { bg: "#fbe8f1", accent: "#b8336f", ink: "#7d1747", label: "Bouting" },
  lesson: { bg: "#e4f5ea", accent: "#2e7d4f", ink: "#17502c", label: "Lessons" },
  conditioning: { bg: "#fde9eb", accent: "#b83a4b", ink: "#7f1d2b", label: "Conditioning" },
  break: { bg: "#f1f5f9", accent: "#64748b", ink: "#334155", label: "Break" },
  closing: { bg: "#eef2f6", accent: "#475569", ink: "#1e293b", label: "Closing" },
  equipment: { bg: "#f4f4f2", accent: "#6b665c", ink: "#44403c", label: "Equipment" },
  other: { bg: "#f6f7f9", accent: "#5b6673", ink: "#334155", label: "Other" },
};

export const blockStyle = (category: string) => BLOCK_TYPE_STYLE[category] ?? BLOCK_TYPE_STYLE.other;
