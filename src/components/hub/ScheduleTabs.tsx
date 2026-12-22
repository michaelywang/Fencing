import { LinkTabs } from "./bits";

const TABS = [
  { key: "list", href: "/schedule", label: "List" },
  { key: "week", href: "/week", label: "Week" },
  { key: "month", href: "/month", label: "Month" },
  { key: "season", href: "/season", label: "Season" },
] as const;

export function ScheduleTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return <LinkTabs label="Schedule views" tabs={TABS.map((t) => ({ href: t.href, label: t.label, active: t.key === active }))} />;
}
