import { CoachProvider } from "@/components/coach/CoachContext";
import { CoachNav } from "@/components/coach/CoachNav";
import { TrackBar } from "@/components/coach/TrackBar";
import { listWorkspaces } from "@/server/services/scope";
import { after } from "next/server";
import { getCurriculum } from "@/server/services/curriculum";
import { AppearanceStyle } from "@/components/AppearanceStyle";
import { CurriculumProvider } from "@/components/CurriculumContext";
import { resolvePalette } from "@/lib/appearance";
import { maybeAutoSync } from "@/server/services/competitions";
import { requireCoachPage } from "@/server/http";
import { getSettings, listLocations } from "@/server/services/settings";
import { listUsers } from "@/server/services/accounts";
import { todayInTimeZone } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Coach planner", template: "%s · Coach planner" } };

/** Every /coach page requires a valid session (checked on the server, per request). */
export default async function CoachLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCoachPage();
  // Daily check of the official competition schedule (in the background, after the page is sent).
  after(() => maybeAutoSync());
  const [settings, locations, users, workspaces, curriculum] = await Promise.all([getSettings(), listLocations({ includeArchived: true }), listUsers(), listWorkspaces(), getCurriculum()]);
  return (
    <CoachProvider
      value={{
        user: session.user,
        settings: {
          timezone: settings.timezone,
          defaultPracticeMinutes: settings.defaultPracticeMinutes,
          defaultPracticeStart: settings.defaultPracticeStart,
          defaultPracticeLocationId: settings.defaultPracticeLocationId,
          defaultMeetLocationId: settings.defaultMeetLocationId,
          teamName: settings.teamName,
        },
        locations: locations.map((l) => ({ id: l.id, name: l.name, shortName: l.shortName, address: l.address, kind: l.kind, archivedAt: l.archivedAt })),
        coachNames: users.filter((u) => !u.disabledAt).map((u) => u.name),
        today: todayInTimeZone(settings.timezone),
        workspaces,
      }}
    >
      <CurriculumProvider value={curriculum}>
        <div className="min-h-dvh" data-selection={resolvePalette(settings.appearance).selection}>
          <AppearanceStyle appearance={settings.appearance} />
          <CoachNav />
          <TrackBar />
          <main id="main" className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-4">
            {children}
          </main>
        </div>
      </CurriculumProvider>
    </CoachProvider>
  );
}
