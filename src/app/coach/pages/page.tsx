import { PagesPage } from "@/components/coach/PagesPage";
import { HUB_PAGES, type HubPage } from "@/lib/hub/pages";
import { requireCoachPage } from "@/server/http";
import { listSections } from "@/server/services/pages";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pages" };

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  await requireCoachPage();
  const { page } = await searchParams;
  return <PagesPage sections={await listSections()} initialPage={HUB_PAGES.includes(page as HubPage) ? (page as HubPage) : HUB_PAGES[0]} />;
}
