import { PostsPage } from "@/components/coach/PostsPage";
import { todayInTimeZone } from "@/lib/dates";
import { requireCoachPage } from "@/server/http";
import { linkableEvents, listPosts } from "@/server/services/posts";
import { getSettings } from "@/server/services/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Posts" };

export default async function Page() {
  await requireCoachPage();
  const { timezone } = await getSettings();
  const [posts, events] = await Promise.all([listPosts(), linkableEvents(todayInTimeZone(timezone))]);
  return <PostsPage posts={posts} events={events} />;
}
