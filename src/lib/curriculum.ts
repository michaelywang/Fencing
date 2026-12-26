/**
 * Themes (for every weapon, or for one) and their subcategories. Pure and
 * client-safe. Coaches add, rename, recolor and archive them. How practices
 * roll up into themes is in exercises.ts.
 */
import { WEAPONS, type Weapon } from "./weapons";

export type ThemeWeapon = "all" | Weapon;
export const THEME_WEAPONS: ThemeWeapon[] = ["all", ...WEAPONS];
export const THEME_WEAPON_LABEL: Record<ThemeWeapon, string> = { all: "All weapons", foil: "Foil", epee: "Épée", saber: "Saber" };

export interface CurriculumCategory {
  id: string;
  themeId: string;
  key: string;
  name: string;
  description: string;
  sortOrder: number;
  archived: boolean;
}

export interface CurriculumTheme {
  id: string;
  weapon: ThemeWeapon;
  key: string;
  name: string;
  description: string;
  color: string;
  sortOrder: number;
  archived: boolean;
  categories: CurriculumCategory[];
}

export interface Curriculum {
  themes: CurriculumTheme[];
}

export interface CurriculumIndex {
  theme: (id: string | null | undefined) => CurriculumTheme | null;
  category: (id: string | null | undefined) => CurriculumCategory | null;
}

export function indexCurriculum(c: Curriculum | null | undefined): CurriculumIndex {
  const themes = c?.themes ?? [];
  const byTheme = new Map(themes.map((t) => [t.id, t]));
  const byCat = new Map(themes.flatMap((t) => t.categories.map((k) => [k.id, k] as const)));
  return {
    theme: (id) => (id ? byTheme.get(id) ?? null : null),
    category: (id) => (id ? byCat.get(id) ?? null : null),
  };
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "theme"
  );
}

/**
 * Finds a theme (and subcategory) by name or key. Themes for everyone come
 * first, except that an exercise for one weapon looks at that weapon's own
 * themes first. `category` is null when the subcategory isn't there.
 */
export function findTheme(c: Curriculum, themeRef: string, categoryRef?: string, weapons?: readonly Weapon[]): { theme: CurriculumTheme; category: CurriculumCategory | null } | null {
  const same = (x: { key: string; name: string }, ref: string) => x.name.toLowerCase() === ref.trim().toLowerCase() || x.key === ref.trim().toLowerCase() || x.key === slugify(ref);
  const hits = c.themes.filter((t) => !t.archived && same(t, themeRef) && (t.weapon === "all" || !weapons?.length || weapons.includes(t.weapon)));
  const own = weapons?.length === 1 ? hits.find((t) => t.weapon !== "all") : undefined;
  const theme = own ?? hits.find((t) => t.weapon === "all") ?? hits[0];
  if (!theme) return null;
  return { theme, category: categoryRef?.trim() ? (theme.categories.find((k) => !k.archived && same(k, categoryRef)) ?? null) : null };
}

/**
 * Colors offered for a new theme. White text is readable on each of them, and
 * neighbors stay apart for color-blind readers. The name is always shown too.
 */
export const THEME_COLORS = ["#b45309", "#334155", "#0369a1", "#15803d", "#7c3aed", "#b91c1c", "#0f766e", "#c026d3", "#4d7c0f", "#1d4ed8", "#be185d", "#854d0e"] as const;

/** The first color no active theme uses yet. */
export function nextThemeColor(c: Curriculum | null | undefined): string {
  const used = new Set((c?.themes ?? []).filter((t) => !t.archived).map((t) => t.color.toLowerCase()));
  return THEME_COLORS.find((x) => !used.has(x)) ?? THEME_COLORS[used.size % THEME_COLORS.length];
}
