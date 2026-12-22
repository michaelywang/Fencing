import Link from "next/link";
import { Wordmark } from "@/components/Logo";
import { PublicNav } from "@/components/public/PublicNav";
import { UrgentBanner } from "@/components/hub/UrgentBanner";
import { getPublicMeta } from "@/server/services/public";
import { getPublishedRosterSeasons, getUrgentPosts } from "@/server/services/publicHub";
import { getSettings } from "@/server/services/settings";
import { getCurriculum } from "@/server/services/curriculum";
import { AppearanceStyle } from "@/components/AppearanceStyle";
import { CurriculumProvider } from "@/components/CurriculumContext";
import { resolvePalette } from "@/lib/appearance";
import { formatTimestamp } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [meta, settings, curriculum, urgent, rosters] = await Promise.all([getPublicMeta(), getSettings(), getCurriculum(), getUrgentPosts(), getPublishedRosterSeasons()]);
  return (
    <CurriculumProvider value={curriculum}>
    <div className="flex min-h-dvh flex-col" data-selection={resolvePalette(settings.appearance).selection}>
      <AppearanceStyle appearance={settings.appearance} />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="no-print hub-stripe relative border-b-4 border-gl-red bg-gl-blue text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <Link href="/" className="on-dark rounded-md">
            <Wordmark name={meta.shortName} sub="Team Hub" />
          </Link>
          <PublicNav showRoster={rosters.length > 0} />
        </div>
      </header>
      <UrgentBanner posts={urgent} />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-4 sm:py-7">
        {children}
      </main>
      <footer className="no-print border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-slate-600">
          <p>
            {meta.lastUpdatedAt ? <>Last updated {formatTimestamp(meta.lastUpdatedAt, meta.timezone)}</> : null}
            {meta.lastNote ? <> · “{meta.lastNote}”</> : null}
          </p>
          <p className="flex flex-wrap items-center gap-3">
            <span>{meta.teamName} · Team Hub</span>
            <Link href="/subscribe" className="font-semibold text-gl-blue underline">
              📅 Add to your calendar
            </Link>
            <Link href="/login" className="font-semibold text-gl-blue underline">
              Coach sign-in
            </Link>
          </p>
        </div>
      </footer>
    </div>
    </CurriculumProvider>
  );
}
