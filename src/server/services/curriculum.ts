import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbOrTx, type Tx } from "@/server/db";
import { curriculumCategories, curriculumThemes } from "@/server/db/schema";
import { notFound } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import { line, rich } from "@/lib/schemas";
import { findTheme, nextThemeColor, slugify, type Curriculum, type ThemeWeapon } from "@/lib/curriculum";
import type { ImportTheme } from "@/lib/importFormat";
import type { Weapon } from "@/lib/weapons";
import { audit } from "@/server/audit";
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
const themeFields = {
  weapon: z.enum(["all", "foil", "epee", "saber"]),
  name: line(120).refine((s) => s.trim().length > 0, "Give the theme a name"),
  description: rich(2000),
  color,
};
const categoryFields = {
  name: line(120).refine((s) => s.trim().length > 0, "Give the subcategory a name"),
  description: rich(1000),
};
const position = { sortOrder: z.number().int().min(0).max(1000), archived: z.boolean() };
const themeInput = z.object({ ...themeFields, description: themeFields.description.default(""), color: color.default("#475569"), key: line(60).optional() });
const categoryInput = z.object({ ...categoryFields, description: categoryFields.description.default(""), themeId: z.uuid(), key: line(60).optional() });
// Changes come without defaults: a field that isn't sent keeps its value.
const themePatch = z.object({ ...themeFields, ...position }).partial();
const categoryPatch = z.object({ ...categoryFields, ...position }).partial();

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
  if (!isUuid(id)) throw notFound("Subcategory not found.");
  const d = categoryPatch.parse(input);
  const db = getDb();
  const [cur] = await db.select().from(curriculumCategories).where(eq(curriculumCategories.id, id)).limit(1);
  if (!cur) throw notFound("Subcategory not found.");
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

const orderInput = z.object({ kind: z.enum(["themes", "categories"]), ids: z.array(z.uuid()).min(1).max(200) });

/** Puts themes, or the subcategories of one theme, in the given order. */
export async function setCurriculumOrder(actor: SessionUser, input: unknown): Promise<Curriculum> {
  const { kind, ids } = orderInput.parse(input);
  const table = kind === "themes" ? curriculumThemes : curriculumCategories;
  await getDb().transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.update(table).set({ sortOrder: i, updatedAt: sql`now()` }).where(eq(table.id, id));
    await audit(tx, actor.id, `curriculum.${kind}.reordered`, { ids });
  });
  return getCurriculum();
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
        .values({ weapon: t.weapon, key: await uniqueThemeKey(tx, t.weapon, key), name: t.name, description: t.description ?? "", color: (t.color ?? nextThemeColor(await getCurriculum(tx))).toLowerCase(), sortOrder: max + 1 })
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
        out.lines.push(`New subcategory: ${t.name} › ${c.name}`);
      } else if (c.name !== cat.name || (c.description !== undefined && c.description !== cat.description)) {
        await tx
          .update(curriculumCategories)
          .set({ name: c.name, description: c.description ?? cat.description, updatedAt: sql`now()` })
          .where(eq(curriculumCategories.id, cat.id));
        out.lines.push(`Updated subcategory: ${t.name} › ${c.name}`);
      }
    }
  }
  return out;
}

/** Resolves an import reference ("Theme / Category", a key, or {theme, category}). */
export function resolveCurriculumRef(
  curriculum: Curriculum,
  lanes: readonly Weapon[] | "shared",
  ref: string | { theme: string; category?: string } | undefined,
): { themeId: string; categoryId: string | null } | null {
  if (!ref) return null;
  const [themeRef, catRef] = typeof ref === "string" ? ref.split(/\s*[/›>]\s*/, 2) : [ref.theme, ref.category];
  const found = themeRef ? findTheme(curriculum, themeRef, catRef, lanes === "shared" ? undefined : lanes) : null;
  return found ? { themeId: found.theme.id, categoryId: found.category?.id ?? null } : null;
}
