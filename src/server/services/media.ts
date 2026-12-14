import "server-only";
import { createHash } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/server/db";
import { media, publicEvents } from "@/server/db/schema";
import { AppError, badRequest, notFound } from "@/server/errors";
import type { SessionUser } from "@/server/auth/sessions";
import { audit } from "@/server/audit";
import { isUuid } from "./ids";

/** Drill pictures/diagrams. Kept small: phones' photos are resized in the browser before upload. */
export const MAX_MEDIA_BYTES = 3 * 1024 * 1024;

const SIGNATURES: Array<{ type: string; test: (b: Buffer) => boolean }> = [
  { type: "image/png", test: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: "image/jpeg", test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/gif", test: (b) => b.length > 6 && (b.subarray(0, 6).toString("ascii") === "GIF87a" || b.subarray(0, 6).toString("ascii") === "GIF89a") },
  { type: "image/webp", test: (b) => b.length > 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP" },
];

/** The real image type from the file's first bytes (never trusts the declared type; SVG is not accepted). */
export function sniffImageType(b: Buffer): string | null {
  return SIGNATURES.find((s) => s.test(b))?.type ?? null;
}

export function cleanFilename(name: string): string {
  return name
    .replace(/[\\/]/g, "_")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>"'`]/g, "")
    .trim()
    .slice(0, 160);
}

export interface MediaInfo {
  id: string;
  filename: string;
  contentType: string;
  size: number;
}

/** Stores an uploaded image (identical files are stored once). */
export async function saveMedia(actor: SessionUser | null, data: Buffer, filename: string, db: DbOrTx = getDb()): Promise<MediaInfo> {
  if (data.length === 0) throw badRequest("The file is empty.");
  if (data.length > MAX_MEDIA_BYTES) throw new AppError(413, "too_large", `Pictures can be at most ${Math.round(MAX_MEDIA_BYTES / 1024 / 1024)} MB.`);
  const type = sniffImageType(data);
  if (!type) throw badRequest("Use a PNG, JPEG, GIF or WebP picture.");
  const sha256 = createHash("sha256").update(data).digest("hex");
  const name = cleanFilename(filename) || "picture";
  const [existing] = await db.select({ id: media.id, filename: media.filename, contentType: media.contentType, size: media.size }).from(media).where(eq(media.sha256, sha256)).limit(1);
  if (existing) return existing;
  const [row] = await db.insert(media).values({ filename: name, contentType: type, size: data.length, sha256, data, createdBy: actor?.id ?? null }).returning({ id: media.id, filename: media.filename, contentType: media.contentType, size: media.size });
  if (actor) await audit(db, actor.id, "media.uploaded", { id: row.id, filename: name, size: data.length });
  return row;
}

export async function getMedia(id: string, db: DbOrTx = getDb()) {
  if (!isUuid(id)) throw notFound("Picture not found.");
  const [row] = await db.select().from(media).where(eq(media.id, id)).limit(1);
  if (!row) throw notFound("Picture not found.");
  return row;
}

export async function listMediaInfo(ids: string[], db: DbOrTx = getDb()): Promise<MediaInfo[]> {
  const valid = ids.filter(isUuid);
  if (!valid.length) return [];
  return db.select({ id: media.id, filename: media.filename, contentType: media.contentType, size: media.size }).from(media).where(inArray(media.id, valid));
}

/** True when a PUBLISHED practice shows this picture (students may load it without signing in). */
export async function isMediaPublic(id: string, db: DbOrTx = getDb()): Promise<boolean> {
  if (!isUuid(id)) return false;
  const probe = JSON.stringify([{ imageId: id }]);
  const rows = await db.select({ one: sql<number>`1` }).from(publicEvents).where(sql`${publicEvents.payload} -> 'blocks' @> ${probe}::jsonb`).limit(1);
  return rows.length > 0;
}
