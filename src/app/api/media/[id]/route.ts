import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, getCurrentSession } from "@/server/http";
import { notFound } from "@/server/errors";
import { getMedia, isMediaPublic } from "@/server/services/media";

/**
 * Serves a picture. Signed-in coaches can see any upload; everyone else only
 * pictures that appear in a PUBLISHED practice plan.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const session = await getCurrentSession();
    const isPublic = await isMediaPublic(id);
    if (!session && !isPublic) throw notFound("Picture not found.");
    const row = await getMedia(id);
    return new NextResponse(new Uint8Array(row.data), {
      headers: {
        "Content-Type": row.contentType,
        "Content-Length": String(row.size),
        // content for an id never changes; public copies may be cached briefly by browsers only
        "Cache-Control": isPublic ? "public, max-age=3600" : "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (err) {
    const res = errorResponse(err);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
}
