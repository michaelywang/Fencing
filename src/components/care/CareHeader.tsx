import { LinkTabs, PageTitle } from "@/components/hub/bits";
import { CARE_HREF } from "@/lib/hub/pages";

/** Title, tabs and the note every Injury Care page carries. The note is part of the page, so it can't be edited away. */
export function CareHeader({ tab }: { tab: keyof typeof CARE_HREF }) {
  return (
    <>
      <PageTitle title="Injury Care">{tab === "prevent" ? "Strength and prehab for the spots fencing works hardest." : "What to do when something hurts, and how to come back step by step."}</PageTitle>
      <LinkTabs
        label="Injury Care"
        tabs={[
          { href: CARE_HREF.prevent, label: "Prevent", active: tab === "prevent" },
          { href: CARE_HREF.recover, label: "Recover", active: tab === "recover" },
        ]}
      />
      <p role="note" data-testid="care-note" className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-base leading-snug text-slate-800">
        <strong>General information, not medical advice.</strong> These pages share published research and common sports medicine practice. They can&apos;t tell what is wrong with you. For a serious injury, or pain that doesn&apos;t go away, see a doctor or the school athletic trainer.
      </p>
    </>
  );
}
