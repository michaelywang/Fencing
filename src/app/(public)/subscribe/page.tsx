import { headers } from "next/headers";
import { appUrlFrom } from "@/server/http";
import { getPublicMeta } from "@/server/services/public";
import { CopyField } from "@/components/public/CopyField";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add to your calendar" };

/** How students and families subscribe to the published schedule on their phones. */
export default async function SubscribePage() {
  const meta = await getPublicMeta();
  const base = appUrlFrom(await headers());
  const host = base.replace(/^https?:\/\//, "");
  const feeds = [
    { title: "Everything", text: "Practices, meets, tournaments and closures.", path: "/api/public/calendar.ics" },
    { title: "Meets only", text: "Meets and tournaments with report and bus times.", path: "/api/public/calendar.ics?only=meets" },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Add the {meta.shortName} schedule to your calendar</h1>
      <p className="text-slate-700">
        Subscribe once and your phone keeps itself up to date: new practices, time and bus changes, and cancellations appear on their own (calendar apps check every few hours).
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {feeds.map((f) => (
          <section key={f.path} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-lg font-bold text-gl-blue">{f.title}</h2>
            <p className="text-sm text-slate-600">{f.text}</p>
            <a href={`webcal://${host}${f.path}`} className="inline-flex h-10 items-center rounded-md bg-gl-blue px-4 text-sm font-semibold text-white hover:brightness-110">
              📅 Subscribe on this device
            </a>
            <CopyField label={`${f.title} calendar link`} value={`${base}${f.path}`} />
          </section>
        ))}
      </div>
      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <h2 className="text-base font-bold text-slate-900">Step by step</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>iPhone / iPad / Mac:</strong> tap <em>Subscribe on this device</em>, then <em>Subscribe</em>.
          </li>
          <li>
            <strong>Google Calendar:</strong> copy the link, open calendar.google.com on a computer → <em>Other calendars</em> → <em>+</em> → <em>From URL</em>, paste and add. It then shows on your Android phone too.
          </li>
          <li>
            <strong>Outlook:</strong> <em>Add calendar</em> → <em>Subscribe from web</em>, paste the link.
          </li>
        </ul>
        <p className="text-xs text-slate-500">Only the published schedule is included. Canceled events stay on the calendar marked “CANCELED” with the reason.</p>
      </section>
    </div>
  );
}
