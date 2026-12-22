import { EmptyLine, PageTitle } from "@/components/hub/bits";
import { PostView } from "@/components/hub/PostView";
import { todayInTimeZone } from "@/lib/dates";
import { getPublicMeta, publicSnapshot } from "@/server/services/public";
import { getPublicPosts } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "News" };

export default async function NewsPage() {
  const { meta, posts } = await publicSnapshot(async (db) => {
    const meta = await getPublicMeta(db);
    return { meta, posts: await getPublicPosts(meta.timezone, {}, db) };
  });
  const today = todayInTimeZone(meta.timezone);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageTitle title="News" />
      {posts.length === 0 ? <EmptyLine>Team news will appear here.</EmptyLine> : null}
      {posts.map((p) => (
        <PostView key={p.id} post={p} timezone={meta.timezone} today={today} linkTitle />
      ))}
    </div>
  );
}
