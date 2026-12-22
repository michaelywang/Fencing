import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { textLinkClass } from "@/components/hub/bits";
import { PostView } from "@/components/hub/PostView";
import { todayInTimeZone } from "@/lib/dates";
import { getPublicMeta } from "@/server/services/public";
import { getPublicPost } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { timezone } = await getPublicMeta();
  return { title: (await getPublicPost((await params).id, timezone))?.title ?? "Not found" };
}

export default async function PostPage({ params }: Props) {
  const { timezone } = await getPublicMeta();
  const post = await getPublicPost((await params).id, timezone);
  if (!post) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <nav aria-label="Back">
        <Link href="/news" className={textLinkClass}>
          ← All news
        </Link>
      </nav>
      <PostView post={post} timezone={timezone} today={todayInTimeZone(timezone)} headingLevel={1} />
    </div>
  );
}
