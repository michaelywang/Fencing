import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb, type DbOrTx, type Tx } from "@/server/db";
import { pageSections, users } from "@/server/db/schema";
import { AppError, ConflictError, badRequest, notFound } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import { audit } from "@/server/audit";
import { HUB_PAGES, sectionInputSchema, type CoachSection, type HubPage } from "@/lib/hub/pages";
import { slugify } from "@/lib/text";
import { isUuid } from "./ids";

type Row = typeof pageSections.$inferSelect;

async function toCoach(rows: Row[], db: DbOrTx): Promise<CoachSection[]> {
  const names = new Map((await db.select({ id: users.id, name: users.name }).from(users)).map((u) => [u.id, u.name]));
  return rows.map((r) => ({
    id: r.id,
    page: r.page,
    key: r.key,
    title: r.title,
    body: r.body,
    links: r.links,
    videos: r.videos,
    exercises: r.exercises,
    diagrams: r.diagrams,
    published: r.published,
    coachNote: r.coachNote,
    version: r.version,
    updatedAt: new Date(r.updatedAt).toISOString(),
    updatedByName: r.updatedBy ? (names.get(r.updatedBy) ?? null) : null,
  }));
}

/** Every section, published or not, with its private note (coach pages only). */
export async function listSections(db: DbOrTx = getDb()): Promise<CoachSection[]> {
  return toCoach(await db.select().from(pageSections).orderBy(asc(pageSections.page), asc(pageSections.sortOrder), asc(pageSections.title)), db);
}

function readPage(v: unknown): HubPage {
  if (!HUB_PAGES.includes(v as HubPage)) throw badRequest("Unknown page.");
  return v as HubPage;
}

/** Serializes changes to a page's list of sections. */
const lockPage = (tx: Tx, page: HubPage) => tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"page_sections:" + page}))`);

export async function createSection(actor: SessionUser, pageInput: unknown, input: unknown): Promise<CoachSection> {
  const page = readPage(pageInput);
  const d = sectionInputSchema.parse(input);
  return getDb().transaction(async (tx) => {
    await lockPage(tx, page);
    const existing = await tx.select({ key: pageSections.key, sortOrder: pageSections.sortOrder }).from(pageSections).where(eq(pageSections.page, page));
    const taken = new Set(existing.map((s) => s.key));
    const base = slugify(d.title).slice(0, 60) || "section";
    let key = base;
    for (let i = 2; taken.has(key); i++) key = `${base}-${i}`;
    const [row] = await tx
      .insert(pageSections)
      .values({ page, key, ...d, sortOrder: Math.max(0, ...existing.map((s) => s.sortOrder)) + 10, updatedBy: actor.id })
      .returning();
    await audit(tx, actor.id, "page.section_created", { id: row.id, page, key });
    return (await toCoach([row], tx))[0];
  });
}

async function lockSection(tx: Tx, id: string, baseVersion: unknown): Promise<Row> {
  if (!isUuid(id)) throw notFound("Section not found.");
  const [cur] = await tx.select().from(pageSections).where(eq(pageSections.id, id)).for("update").limit(1);
  if (!cur) throw notFound("Section not found.");
  if (cur.version !== baseVersion) throw new ConflictError({ section: (await toCoach([cur], tx))[0] }, "Another coach changed this section since you opened it.");
  return cur;
}

export async function updateSection(actor: SessionUser, id: string, body: { baseVersion?: unknown; section?: unknown }): Promise<CoachSection> {
  const d = sectionInputSchema.parse(body.section);
  return getDb().transaction(async (tx) => {
    const cur = await lockSection(tx, id, body.baseVersion);
    const [row] = await tx
      .update(pageSections)
      .set({ ...d, version: cur.version + 1, updatedBy: actor.id, updatedAt: sql`now()` as unknown as string })
      .where(eq(pageSections.id, id))
      .returning();
    await audit(tx, actor.id, d.published !== cur.published ? (d.published ? "page.section_published" : "page.section_unpublished") : "page.section_updated", { id, page: cur.page, key: cur.key });
    return (await toCoach([row], tx))[0];
  });
}

/** Deletes an unpublished section (for example a topic the team doesn't need). */
export async function deleteSection(actor: SessionUser, id: string, baseVersion: unknown): Promise<void> {
  await getDb().transaction(async (tx) => {
    const cur = await lockSection(tx, id, baseVersion);
    if (cur.published) throw new AppError(409, "published", "Unpublish this section before deleting it.");
    await tx.delete(pageSections).where(eq(pageSections.id, id));
    await audit(tx, actor.id, "page.section_deleted", { id, page: cur.page, key: cur.key });
  });
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Saves a new order. `expected` is the order the coach started from; a different current order is a conflict. */
export async function reorderSections(actor: SessionUser, pageInput: unknown, ids: string[], expected: string[]): Promise<void> {
  const page = readPage(pageInput);
  await getDb().transaction(async (tx) => {
    await lockPage(tx, page);
    const rows = await tx.select({ id: pageSections.id }).from(pageSections).where(eq(pageSections.page, page)).orderBy(asc(pageSections.sortOrder), asc(pageSections.title));
    const current = rows.map((r) => r.id);
    if (!sameList(current, expected)) throw new ConflictError({}, "Another coach changed this page's order since you opened it.");
    if (!sameList([...ids].sort(), [...current].sort())) throw badRequest("The new order must contain every section once.");
    for (const [i, id] of ids.entries()) await tx.update(pageSections).set({ sortOrder: (i + 1) * 10 }).where(and(eq(pageSections.id, id), eq(pageSections.page, page)));
    await audit(tx, actor.id, "page.reordered", { page });
  });
}
