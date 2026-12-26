/**
 * Order helpers for stored practice blocks.
 *
 * A block belongs to everyone ("shared") or to one or more weapon groups, which
 * work at the same time. `start` is the order of an exercise in the practice.
 * In practices from the older, timed format it is the elapsed minute.
 */
import type { Weapon } from "./weapons";

export interface TimelineBlockLike {
  id: string;
  scope: "shared" | "weapon";
  weapons: readonly Weapon[];
  start: number;
  duration: number;
  title?: string;
  category?: string;
}

export function appliesToWeapon(block: Pick<TimelineBlockLike, "scope" | "weapons">, weapon: Weapon): boolean {
  return block.scope === "shared" || block.weapons.includes(weapon);
}

export function sortBlocks<T extends TimelineBlockLike>(blocks: readonly T[]): T[] {
  // Shared first on ties so they read as the "frame" of the practice.
  return [...blocks].sort(
    (a, b) =>
      a.start - b.start ||
      (a.scope === b.scope ? 0 : a.scope === "shared" ? -1 : 1) ||
      a.duration - b.duration,
  );
}
