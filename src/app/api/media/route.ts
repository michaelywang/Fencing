import { apiRoute } from "@/server/http";
import { AppError } from "@/server/errors";
import { MAX_MEDIA_BYTES, saveMedia } from "@/server/services/media";

/**
 * Upload one picture (raw bytes in the body; `?name=` gives the file name).
 * Coach-only; same-origin (CSRF) check via apiRoute.
 */
export const POST = apiRoute("coach", async ({ req, user }) => {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_MEDIA_BYTES + 1024) throw new AppError(413, "too_large", "Pictures can be at most 3 MB.");
  const buf = Buffer.from(await req.arrayBuffer());
  const name = req.nextUrl.searchParams.get("name") ?? "picture";
  return { media: await saveMedia(user, buf, name) };
});
