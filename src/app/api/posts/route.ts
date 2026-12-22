import { apiRoute, readJson } from "@/server/http";
import type { Body } from "@/server/apiInput";
import { createPost, listPosts } from "@/server/services/posts";

export const GET = apiRoute("coach", async () => ({ posts: await listPosts() }));
export const POST = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<Body>(req);
  return { post: await createPost(user, body.post, body.status) };
});
