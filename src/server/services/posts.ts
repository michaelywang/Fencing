import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb, type DbOrTx, type Tx } from "@/server/db";
import { logicalEvents, posts, publicEvents, users } from "@/server/db/schema";
import { AppError, ConflictError, badRequest, notFound } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import { audit } from "@/server/audit";
import { postInputSchema, urgentEnd, urgentLocal, homeUntilDate, POST_STATUSES, type PostInput, type PostStatus } from "@/lib/hub/posts";
import { addDays, todayInTimeZone } from "@/lib/dates";
import { publicTitle } from "@/lib/meets";
import { getSettings } from "./settings";
import { isUuid } from "./ids";

/** Everything the coach page needs about a post, including who posted it. */
export interface CoachPost extends PostInput {
  id: string;
  status: PostStatus;
  version: number;
  /** Resolved last day on Home (for a draft: as if published today). */
  homeUntilResolved: string;
  publishedAt: string | null;
  publishedByName: string | null;
  editedAt: string | null;
  updatedAt: string;
  updatedByName: string | null;
}

const now = () => sql`now()` as unknown as string;
const iso = (ts: string | null) => (ts ? new Date(ts).toISOString() : null);

type Row = typeof posts.$inferSelect;

async function toCoachPosts(rows: Row[], db: DbOrTx): Promise<CoachPost[]> {
  if (!rows.length) return [];
  const { timezone } = await getSettings(db);
  const names = new Map((await db.select({ id: users.id, name: users.name }).from(users)).map((u) => [u.id, u.name]));
  const eventDates = new Map((await db.select({ id: publicEvents.logicalId, date: publicEvents.date }).from(publicEvents)).map((e) => [e.id, e.date]));
  const today = todayInTimeZone(timezone);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    message: r.message,
    from: r.fromGroup,
    section: r.section,
    eventId: r.eventId,
    links: r.links,
    response: r.responseKind && r.responseUrl && r.respondBy ? { kind: r.responseKind, url: r.responseUrl, respondBy: r.respondBy } : null,
    outcome: r.outcome,
    urgentUntil: urgentLocal(iso(r.urgentUntil), timezone),
    homeUntil: r.homeUntil,
    status: r.status,
    version: r.version,
    homeUntilResolved: homeUntilDate({ homeUntil: r.homeUntil, publishedOn: r.publishedAt ? todayInTimeZone(timezone, new Date(r.publishedAt)) : today, eventDate: r.eventId ? eventDates.get(r.eventId) : null, respondBy: r.respondBy }),
    publishedAt: iso(r.publishedAt),
    publishedByName: r.publishedBy ? (names.get(r.publishedBy) ?? null) : null,
    editedAt: iso(r.editedAt),
    updatedAt: iso(r.updatedAt)!,
    updatedByName: r.updatedBy ? (names.get(r.updatedBy) ?? null) : null,
  }));
}

/** Drafts first, then newest. */
export async function listPosts(db: DbOrTx = getDb()): Promise<CoachPost[]> {
  const rows = await db
    .select()
    .from(posts)
    .orderBy(sql`(${posts.status} = 'draft') DESC`, desc(sql`coalesce(${posts.publishedAt}, ${posts.updatedAt})`))
    .limit(500);
  return toCoachPosts(rows, db);
}

export interface LinkableEvent {
  id: string;
  title: string;
  date: string;
  kind: string;
}

/** Published events a post can be linked to: the last month and everything ahead. */
export async function linkableEvents(today: string, db: DbOrTx = getDb()): Promise<LinkableEvent[]> {
  const rows = await db.select({ payload: publicEvents.payload }).from(publicEvents).where(sql`${publicEvents.date} >= ${addDays(today, -30)}`).orderBy(publicEvents.date).limit(400);
  return rows.filter((r) => r.payload.kind !== "holiday").map(({ payload: e }) => ({ id: e.id, title: publicTitle(e) || e.theme || "", date: e.date, kind: e.kind }));
}

async function valuesOf(tx: Tx, d: PostInput, timezone: string) {
  if (d.eventId) {
    const [ev] = await tx.select({ id: logicalEvents.id }).from(logicalEvents).where(eq(logicalEvents.id, d.eventId)).limit(1);
    if (!ev) throw badRequest("The linked event no longer exists. Choose another one.");
  }
  return {
    title: d.title,
    message: d.message,
    fromGroup: d.from,
    section: d.section,
    eventId: d.eventId,
    links: d.links,
    responseKind: d.response?.kind ?? null,
    responseUrl: d.response?.url ?? null,
    respondBy: d.response?.respondBy ?? null,
    outcome: d.outcome,
    urgentUntil: urgentEnd(d.urgentUntil, timezone)?.toISOString() ?? null,
    homeUntil: d.homeUntil,
  };
}

function readStatus(v: unknown): PostStatus {
  if (!POST_STATUSES.includes(v as PostStatus)) throw badRequest("Unknown post status.");
  return v as PostStatus;
}

async function lockPost(tx: Tx, id: string): Promise<Row> {
  if (!isUuid(id)) throw notFound("Post not found.");
  const [row] = await tx.select().from(posts).where(eq(posts.id, id)).for("update").limit(1);
  if (!row) throw notFound("Post not found.");
  return row;
}

async function assertVersion(tx: Tx, row: Row, baseVersion: unknown) {
  if (row.version !== baseVersion) throw new ConflictError({ post: (await toCoachPosts([row], tx))[0] }, "Another coach changed this post since you opened it.");
}

/** Creates a post as a draft, or published straight away. */
export async function createPost(actor: SessionUser, input: unknown, statusInput: unknown = "draft"): Promise<CoachPost> {
  const d = postInputSchema.parse(input);
  const status = readStatus(statusInput);
  if (status === "hidden") throw badRequest("A new post is a draft or published.");
  const db = getDb();
  const { timezone } = await getSettings(db);
  return db.transaction(async (tx) => {
    const published = status === "published" ? { publishedAt: now(), publishedBy: actor.id } : {};
    const [row] = await tx.insert(posts).values({ ...(await valuesOf(tx, d, timezone)), status, ...published, createdBy: actor.id, updatedBy: actor.id }).returning();
    await audit(tx, actor.id, status === "published" ? "post.published" : "post.created", { id: row.id });
    return (await toCoachPosts([row], tx))[0];
  });
}

/** Saves an edit and, optionally, a new status in the same step. */
export async function updatePost(actor: SessionUser, id: string, body: { baseVersion?: unknown; post?: unknown; status?: unknown }): Promise<CoachPost> {
  const d = body.post === undefined ? null : postInputSchema.parse(body.post);
  const status = body.status === undefined ? null : readStatus(body.status);
  const db = getDb();
  const { timezone } = await getSettings(db);
  return db.transaction(async (tx) => {
    const cur = await lockPost(tx, id);
    await assertVersion(tx, cur, body.baseVersion);
    const next = status ?? cur.status;
    if (next === "draft" && cur.publishedAt) throw badRequest("A post that has been published can be hidden, not turned back into a draft.");
    if (next === "hidden" && !cur.publishedAt) throw badRequest("Only a published post can be hidden.");
    const patch: Partial<typeof posts.$inferInsert> = { status: next, version: cur.version + 1, updatedAt: now(), updatedBy: actor.id };
    if (d) {
      const values = await valuesOf(tx, d, timezone);
      const before = { ...cur, urgentUntil: iso(cur.urgentUntil) };
      const changed = (Object.keys(values) as Array<keyof typeof values>).some((k) => JSON.stringify(values[k]) !== JSON.stringify(before[k]));
      Object.assign(patch, values);
      if (changed && cur.publishedAt) patch.editedAt = now();
    }
    if (next === "published" && !cur.publishedAt) Object.assign(patch, { publishedAt: now(), publishedBy: actor.id });
    const [row] = await tx.update(posts).set(patch).where(eq(posts.id, id)).returning();
    await audit(tx, actor.id, next !== cur.status ? `post.${next}` : "post.updated", { id });
    return (await toCoachPosts([row], tx))[0];
  });
}

/** Removes a draft that was never published. Published posts are hidden instead. */
export async function deleteDraft(actor: SessionUser, id: string, baseVersion: number): Promise<void> {
  await getDb().transaction(async (tx) => {
    const cur = await lockPost(tx, id);
    await assertVersion(tx, cur, baseVersion);
    if (cur.publishedAt) throw new AppError(409, "published", "This post has been published. Hide it instead.");
    await tx.delete(posts).where(and(eq(posts.id, id), eq(posts.version, cur.version)));
    await audit(tx, actor.id, "post.draft_deleted", { id });
  });
}
