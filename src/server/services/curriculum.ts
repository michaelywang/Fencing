import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbOrTx, type Tx } from "@/server/db";
import { curriculumCategories, curriculumThemes, events, tracks } from "@/server/db/schema";
import { AppError, badRequest, notFound } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import { line, rich } from "@/lib/schemas";
import { THEME_WEAPONS, indexCurriculum, slugify, suggestTheme, type Curriculum, type ThemeWeapon } from "@/lib/curriculum";
import type { ImportTheme } from "@/lib/importFormat";
import type { Weapon } from "@/lib/weapons";
import { audit } from "@/server/audit";
import { rowToDoc, saveEventTx } from "./events";
import { lockTrack } from "./scope";
import { isUuid } from "./ids";

/** All themes with their categories (archived ones included so old drills still show their labels). */
export async function getCurriculum(db: DbOrTx = getDb()): Promise<Curriculum> {
  const themes = await db.select().from(curriculumThemes).orderBy(asc(curriculumThemes.sortOrder), asc(curriculumThemes.name));
  const cats = await db.select().from(curriculumCategories).orderBy(asc(curriculumCategories.sortOrder), asc(curriculumCategories.name));
  return {
    themes: themes.map((t) => ({
      id: t.id,
      weapon: t.weapon as ThemeWeapon,
      key: t.key,
      name: t.name,
      description: t.description,
      color: t.color,
      sortOrder: t.sortOrder,
      archived: Boolean(t.archivedAt),
      categories: cats
        .filter((c) => c.themeId === t.id)
        .map((c) => ({ id: c.id, themeId: c.themeId, key: c.key, name: c.name, description: c.description, sortOrder: c.sortOrder, archived: Boolean(c.archivedAt) })),
    })),
  };
}

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a color like #1f4f99").transform((s) => s.toLowerCase());
const themeInput = z.object({
  weapon: z.enum(["all", "foil", "epee", "saber"]),
  name: line(120).refine((s) => s.trim().length > 0, "Give the theme a name"),
  description: rich(2000).default(""),
  color: color.default("#475569"),
  key: line(60).optional(),
});
const themePatch = themeInput.partial().extend({ sortOrder: z.number().int().min(0).max(1000).optional(), archived: z.boolean().optional() });
const categoryInput = z.object({
  themeId: z.uuid(),
  name: line(120).refine((s) => s.trim().length > 0, "Give the category a name"),
  description: rich(1000).default(""),
  key: line(60).optional(),
});
const categoryPatch = categoryInput.omit({ themeId: true }).partial().extend({ sortOrder: z.number().int().min(0).max(1000).optional(), archived: z.boolean().optional() });

async function uniqueThemeKey(db: DbOrTx, weapon: string, base: string, exceptId?: string) {
  const rows = await db.select({ id: curriculumThemes.id, key: curriculumThemes.key }).from(curriculumThemes).where(and(eq(curriculumThemes.weapon, weapon as ThemeWeapon), isNull(curriculumThemes.archivedAt)));
  const taken = new Set(rows.filter((r) => r.id !== exceptId).map((r) => r.key));
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}-${i}`;
  return key;
}
async function uniqueCategoryKey(db: DbOrTx, themeId: string, base: string, exceptId?: string) {
  const rows = await db.select({ id: curriculumCategories.id, key: curriculumCategories.key }).from(curriculumCategories).where(and(eq(curriculumCategories.themeId, themeId), isNull(curriculumCategories.archivedAt)));
  const taken = new Set(rows.filter((r) => r.id !== exceptId).map((r) => r.key));
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}-${i}`;
  return key;
}

export async function createTheme(actor: SessionUser, input: unknown) {
  const d = themeInput.parse(input);
  const db = getDb();
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${curriculumThemes.sortOrder}), 0)::int` }).from(curriculumThemes).where(eq(curriculumThemes.weapon, d.weapon));
  const [row] = await db
    .insert(curriculumThemes)
    .values({ weapon: d.weapon, name: d.name.trim(), description: d.description, color: d.color, key: await uniqueThemeKey(db, d.weapon, slugify(d.key || d.name)), sortOrder: max + 1 })
    .returning();
  await audit(db, actor.id, "curriculum.theme.created", { id: row.id, name: row.name });
  return row;
}

export async function updateTheme(actor: SessionUser, id: string, input: unknown) {
  if (!isUuid(id)) throw notFound("Theme not found.");
  const d = themePatch.parse(input);
  const db = getDb();
  const [cur] = await db.select().from(curriculumThemes).where(eq(curriculumThemes.id, id)).limit(1);
  if (!cur) throw notFound("Theme not found.");
  const patch: Partial<typeof curriculumThemes.$inferInsert> = { updatedAt: sql`now()` as unknown as string };
  if (d.name !== undefined) patch.name = d.name.trim();
  if (d.description !== undefined) patch.description = d.description;
  if (d.color !== undefined) patch.color = d.color;
  if (d.sortOrder !== undefined) patch.sortOrder = d.sortOrder;
  if (d.weapon !== undefined && d.weapon !== cur.weapon) {
    patch.weapon = d.weapon;
    patch.key = await uniqueThemeKey(db, d.weapon, cur.key, id);
  }
  if (d.archived !== undefined) patch.archivedAt = d.archived ? (sql`now()` as unknown as string) : null;
  if (d.archived === false) patch.key = await uniqueThemeKey(db, (patch.weapon ?? cur.weapon) as string, cur.key, id);
  const [row] = await db.update(curriculumThemes).set(patch).where(eq(curriculumThemes.id, id)).returning();
  await audit(db, actor.id, "curriculum.theme.updated", { id, ...d });
  return row;
}

export async function createCategory(actor: SessionUser, input: unknown) {
  const d = categoryInput.parse(input);
  const db = getDb();
  const [theme] = await db.select().from(curriculumThemes).where(eq(curriculumThemes.id, d.themeId)).limit(1);
  if (!theme) throw notFound("Theme not found.");
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${curriculumCategories.sortOrder}), 0)::int` }).from(curriculumCategories).where(eq(curriculumCategories.themeId, d.themeId));
  const [row] = await db
    .insert(curriculumCategories)
    .values({ themeId: d.themeId, name: d.name.trim(), description: d.description, key: await uniqueCategoryKey(db, d.themeId, slugify(d.key || d.name)), sortOrder: max + 1 })
    .returning();
  await audit(db, actor.id, "curriculum.category.created", { id: row.id, name: row.name });
  return row;
}

export async function updateCategory(actor: SessionUser, id: string, input: unknown) {
  if (!isUuid(id)) throw notFound("Category not found.");
  const d = categoryPatch.parse(input);
  const db = getDb();
  const [cur] = await db.select().from(curriculumCategories).where(eq(curriculumCategories.id, id)).limit(1);
  if (!cur) throw notFound("Category not found.");
  const patch: Partial<typeof curriculumCategories.$inferInsert> = { updatedAt: sql`now()` as unknown as string };
  if (d.name !== undefined) patch.name = d.name.trim();
  if (d.description !== undefined) patch.description = d.description;
  if (d.sortOrder !== undefined) patch.sortOrder = d.sortOrder;
  if (d.archived !== undefined) patch.archivedAt = d.archived ? (sql`now()` as unknown as string) : null;
  if (d.archived === false) patch.key = await uniqueCategoryKey(db, cur.themeId, cur.key, id);
  const [row] = await db.update(curriculumCategories).set(patch).where(eq(curriculumCategories.id, id)).returning();
  await audit(db, actor.id, "curriculum.category.updated", { id, ...d });
  return row;
}

// ---------------------------------------------------------------------------
// Imports
// ---------------------------------------------------------------------------
/** Creates or updates themes/categories from an import file (by key, else by name). Returns report lines. */
export async function upsertThemesFromImport(tx: Tx, list: ImportTheme[]): Promise<{ created: number; updated: number; unchanged: number; lines: string[] }> {
  const out = { created: 0, updated: 0, unchanged: 0, lines: [] as string[] };
  for (const t of list) {
    const key = slugify(t.key || t.name);
    const [existing] = await tx
      .select()
      .from(curriculumThemes)
      .where(and(eq(curriculumThemes.weapon, t.weapon), isNull(curriculumThemes.archivedAt), sql`(${curriculumThemes.key} = ${key} OR lower(${curriculumThemes.name}) = lower(${t.name}))`))
      .limit(1);
    let themeId: string;
    if (!existing) {
      const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${curriculumThemes.sortOrder}), 0)::int` }).from(curriculumThemes).where(eq(curriculumThemes.weapon, t.weapon));
      const [row] = await tx
        .insert(curriculumThemes)
        .values({ weapon: t.weapon, key: await uniqueThemeKey(tx, t.weapon, key), name: t.name, description: t.description ?? "", color: (t.color ?? "#475569").toLowerCase(), sortOrder: max + 1 })
        .returning({ id: curriculumThemes.id });
      themeId = row.id;
      out.created++;
      out.lines.push(`New theme: ${t.name} (${t.weapon === "all" ? "all weapons" : t.weapon})`);
    } else {
      themeId = existing.id;
      const patch: Partial<typeof curriculumThemes.$inferInsert> = {};
      if (t.name !== existing.name) patch.name = t.name;
      if (t.description !== undefined && t.description !== existing.description) patch.description = t.description;
      if (t.color && t.color.toLowerCase() !== existing.color) patch.color = t.color.toLowerCase();
      if (Object.keys(patch).length) {
        await tx.update(curriculumThemes).set({ ...patch, updatedAt: sql`now()` }).where(eq(curriculumThemes.id, existing.id));
        out.updated++;
        out.lines.push(`Updated theme: ${t.name} (${Object.keys(patch).join(", ")})`);
      } else out.unchanged++;
    }
    for (const c of t.categories ?? []) {
      const ckey = slugify(c.key || c.name);
      const [cat] = await tx
        .select()
        .from(curriculumCategories)
        .where(and(eq(curriculumCategories.themeId, themeId), isNull(curriculumCategories.archivedAt), sql`(${curriculumCategories.key} = ${ckey} OR lower(${curriculumCategories.name}) = lower(${c.name}))`))
        .limit(1);
      if (!cat) {
        const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${curriculumCategories.sortOrder}), 0)::int` }).from(curriculumCategories).where(eq(curriculumCategories.themeId, themeId));
        await tx.insert(curriculumCategories).values({ themeId, key: await uniqueCategoryKey(tx, themeId, ckey), name: c.name, description: c.description ?? "", sortOrder: max + 1 });
        out.lines.push(`New category: ${t.name} › ${c.name}`);
      } else if (c.name !== cat.name || (c.description !== undefined && c.description !== cat.description)) {
        await tx
          .update(curriculumCategories)
          .set({ name: c.name, description: c.description ?? cat.description, updatedAt: sql`now()` })
          .where(eq(curriculumCategories.id, cat.id));
        out.lines.push(`Updated category: ${t.name} › ${c.name}`);
      }
    }
  }
  return out;
}

/**
 * Resolves an import reference ("Theme / Category", a key, or {theme, category})
 * among the themes usable by a block in these lanes.
 */
export function resolveCurriculumRef(
  curriculum: Curriculum,
  lanes: readonly Weapon[] | "shared",
  ref: string | { theme: string; category?: string } | undefined,
): { themeId: string; categoryId: string | null } | null {
  if (!ref) return null;
  const [themeRef, catRef] = typeof ref === "string" ? ref.split(/\s*[/›>]\s*/, 2) : [ref.theme, ref.category];
  if (!themeRef) return null;
  const idx = indexCurriculum(curriculum);
  const candidates = idx.themesFor(lanes);
  const n = themeRef.trim().toLowerCase();
  const theme = candidates.find((t) => t.key === n || t.name.toLowerCase() === n) ?? candidates.find((t) => t.key === slugify(themeRef));
  if (!theme) return null;
  let categoryId: string | null = null;
  if (catRef) {
    const c = catRef.trim().toLowerCase();
    const cat = theme.categories.find((x) => !x.archived && (x.key === c || x.name.toLowerCase() === c || x.key === slugify(catRef)));
    categoryId = cat?.id ?? null;
  }
  return { themeId: theme.id, categoryId };
}

// ---------------------------------------------------------------------------
// Auto-map: suggest themes for a track's unmapped drills (preview, then apply)
// ---------------------------------------------------------------------------
export interface AutoMapPreview {
  rows: number;
  blocks: number;
  byTheme: Array<{ themeId: string; categoryId: string | null; count: number; examples: string[] }>;
  unmatched: number;
}

async function suggestionsFor(db: DbOrTx, trackId: string, opts: { from?: string | null }) {
  const curriculum = await getCurriculum(db);
  const rows = await db
    .select()
    .from(events)
    .where(and(eq(events.trackId, trackId), isNull(events.deletedAt), opts.from ? sql`${events.date} >= ${opts.from}` : undefined));
  const plans: Array<{ rowId: string; version: number; changes: Map<string, { themeId: string; categoryId: string | null }>; titles: Map<string, string> }> = [];
  let unmatched = 0;
  for (const r of rows) {
    if (r.kind !== "practice" && r.kind !== "recovery") continue;
    const doc = rowToDoc(r);
    const changes = new Map<string, { themeId: string; categoryId: string | null }>();
    const titles = new Map<string, string>();
    for (const b of doc.blocks) {
      if (b.themeId) continue;
      const s = suggestTheme(b, curriculum);
      if (!s) {
        if (!["break", "equipment", "closing"].includes(b.category)) unmatched++;
        continue;
      }
      changes.set(b.id, s);
      titles.set(b.id, b.title);
    }
    if (changes.size) plans.push({ rowId: r.id, version: r.version, changes, titles });
  }
  return { plans, unmatched, curriculum };
}

export async function previewAutoMap(trackId: string, opts: { from?: string | null } = {}): Promise<AutoMapPreview> {
  if (!isUuid(trackId)) throw badRequest("Choose a planning track.");
  const { plans, unmatched } = await suggestionsFor(getDb(), trackId, opts);
  const groups = new Map<string, { themeId: string; categoryId: string | null; count: number; examples: string[] }>();
  let blocks = 0;
  for (const p of plans) {
    for (const [id, s] of p.changes) {
      blocks++;
      const k = `${s.themeId}|${s.categoryId ?? ""}`;
      const g = groups.get(k) ?? { ...s, count: 0, examples: [] };
      g.count++;
      if (g.examples.length < 3) g.examples.push(p.titles.get(id) ?? "");
      groups.set(k, g);
    }
  }
  return { rows: plans.length, blocks, byTheme: [...groups.values()].sort((a, b) => b.count - a.count), unmatched };
}

/** Applies the suggestions to the track's working copies (drafts; publish as usual). */
export async function applyAutoMap(actor: SessionUser, trackId: string, opts: { from?: string | null } = {}) {
  if (!isUuid(trackId)) throw badRequest("Choose a planning track.");
  return getDb().transaction(async (tx) => {
    await lockTrack(tx, trackId);
    const { plans } = await suggestionsFor(tx, trackId, opts);
    let blocks = 0;
    for (const p of plans) {
      const [row] = await tx.select().from(events).where(eq(events.id, p.rowId)).limit(1);
      if (!row || row.deletedAt) continue;
      const doc = rowToDoc(row);
      const next = {
        ...doc,
        blocks: doc.blocks.map((b) => {
          const s = p.changes.get(b.id);
          if (!s || b.themeId) return b;
          blocks++;
          return { ...b, themeId: s.themeId, categoryId: s.categoryId };
        }),
      };
      await saveEventTx(tx, actor, row.id, null, next, { action: "edit", summary: "Mapped drills to curriculum themes (auto)" });
    }
    const [t] = await tx.select({ name: tracks.name }).from(tracks).where(eq(tracks.id, trackId)).limit(1);
    await audit(tx, actor.id, "curriculum.automap", { trackId, rows: plans.length, blocks });
    if (!t) throw new AppError(404, "not_found", "Track not found.");
    return { rows: plans.length, blocks };
  });
}

export { THEME_WEAPONS };
