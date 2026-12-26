"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/Logo";
import { cx } from "@/components/ui";
import { api } from "@/lib/api-client";
import { useCoach } from "./CoachContext";
import { TRACKLESS, useTrackHref } from "./TrackBar";

interface NavLink {
  href: string;
  label: string;
  hint?: string;
}

/** Everyday pages: always visible on iPad and desktop. */
const PRIMARY: NavLink[] = [
  { href: "/coach/week", label: "Week" },
  { href: "/coach/calendar", label: "Month" },
  { href: "/coach/season", label: "Season" },
  { href: "/coach/drills", label: "Exercises" },
  { href: "/coach/curriculum", label: "Themes" },
  { href: "/coach/competitions", label: "Meets" },
  { href: "/coach/publish", label: "Publish" },
  { href: "/coach/posts", label: "Posts" },
  { href: "/coach/pages", label: "Pages" },
];

/** The rest of the team hub: not part of a planning track either. */
const HUB: NavLink[] = [
  { href: "/coach/roster", label: "Roster", hint: "Fencers by squad" },
  { href: "/coach/results", label: "Results", hint: "Enter team scores" },
];

/** Occasional tools, grouped under “More”. */
const MORE: NavLink[] = [
  { href: "/coach/log", label: "Practice log", hint: "Look back, or download a spreadsheet" },
  { href: "/coach/import", label: "Import a plan", hint: "Load a JSON season plan into a track" },
  { href: "/coach/tracks", label: "Tracks", hint: "Compare alternative plans (A/B/C)" },
  { href: "/coach/templates", label: "Templates", hint: "Reusable practice outlines" },
  { href: "/coach/backups", label: "Published backups", hint: "Restore an earlier public schedule" },
  { href: "/coach/trash", label: "Trash", hint: "Restore or permanently delete" },
];
const ADMIN: NavLink = { href: "/coach/admin", label: "Admin & colors", hint: "Accounts, team settings, appearance" };

/** Closes a popup on an outside click or Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

export function CoachNav() {
  const { user } = useCoach();
  const pathname = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [more, setMore] = useState(false);
  const menuRef = useDismiss(menu, () => setMenu(false));
  const moreRef = useDismiss(more, () => setMore(false));
  const withTrack = useTrackHref();
  const to = (l: NavLink) => (l.href === ADMIN.href || TRACKLESS.some((p) => l.href.startsWith(p)) ? l.href : withTrack(l.href));
  const extra = user.role === "admin" ? [...MORE, ADMIN] : MORE;
  const active = (l: NavLink) => pathname.startsWith(l.href);
  const moreActive = [...HUB, ...extra].find(active);

  async function signOut() {
    try {
      await api("/api/auth/logout", { method: "POST", body: {} });
    } finally {
      for (const k of Object.keys(localStorage)) if (k.startsWith("glf.backup.")) localStorage.removeItem(k);
      router.replace("/login");
      router.refresh();
    }
  }

  const menuLink = (l: NavLink, onClick: () => void) => (
    <Link key={l.href} role="menuitem" href={to(l)} onClick={onClick} className={cx("block px-3 py-2 text-sm hover:bg-slate-100", active(l) && "bg-slate-50 font-bold text-gl-blue")}>
      {l.label}
      {l.hint ? <span className="block text-xs font-normal text-slate-500">{l.hint}</span> : null}
    </Link>
  );

  const moreItems = (onClick: () => void) => (
    <>
      <div role="group" aria-label="Team hub">
        <p aria-hidden className="px-3 pb-0.5 pt-1.5 text-xs font-bold text-slate-600">
          Team hub
        </p>
        {HUB.map((l) => menuLink(l, onClick))}
      </div>
      <hr className="my-1 border-slate-200" />
      {extra.map((l) => menuLink(l, onClick))}
    </>
  );

  return (
    <header className="no-print sticky top-0 z-40 border-b-4 border-gl-red bg-gl-blue text-white">
      <div className="on-dark mx-auto flex max-w-[1600px] items-center gap-3 px-3 py-1.5">
        <Link href={withTrack("/coach/calendar")} className="shrink-0 rounded-md">
          <Wordmark name="GL Fencing" sub="Coach planner" />
        </Link>
        <nav aria-label="Coach" className="hidden flex-1 lg:block">
          <ul className="flex flex-wrap items-center gap-0.5">
            {PRIMARY.map((l) => (
              <li key={l.href}>
                <Link
                  href={to(l)}
                  aria-current={active(l) ? "page" : undefined}
                  className={cx("inline-flex h-9 items-center rounded-md px-2.5 text-sm font-semibold", active(l) ? "bg-white text-gl-blue" : "text-white hover:bg-white/10")}
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li className="relative">
              <div ref={moreRef}>
                <button
                  type="button"
                  aria-expanded={more}
                  aria-haspopup="menu"
                  onClick={() => setMore((v) => !v)}
                  className={cx("inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-semibold", moreActive ? "bg-white text-gl-blue" : "text-white hover:bg-white/10")}
                >
                  {moreActive ? moreActive.label : "More"} <span aria-hidden>▾</span>
                </button>
                {more ? (
                  <div role="menu" className="absolute left-0 mt-1 max-h-[80dvh] w-72 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 text-slate-800 shadow-xl">
                    {moreItems(() => setMore(false))}
                  </div>
                ) : null}
              </div>
            </li>
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/" target="_blank" className="hidden rounded-md px-2 py-1 text-sm font-semibold text-blue-100 underline hover:text-white sm:inline lg:hidden xl:inline">
            Public site ↗
          </Link>
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-expanded={menu}
              aria-haspopup="menu"
              onClick={() => setMenu((v) => !v)}
              className="touch-target flex h-9 items-center gap-1 rounded-md bg-white/10 px-2.5 text-sm font-semibold hover:bg-white/20"
            >
              <span className="hidden max-w-28 truncate lg:inline xl:max-w-48">{user.name}</span>
              <span className="lg:hidden">Menu</span>
              <span aria-hidden>▾</span>
            </button>
            {menu ? (
              <div role="menu" className="absolute right-0 mt-1 max-h-[80dvh] w-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 text-slate-800 shadow-xl">
                <div className="lg:hidden">
                  <div className="grid grid-cols-2 gap-1 p-2">
                    {PRIMARY.map((l) => (
                      <Link
                        key={l.href}
                        role="menuitem"
                        href={to(l)}
                        onClick={() => setMenu(false)}
                        className={cx("rounded-md px-2 py-2 text-center text-sm font-semibold", active(l) ? "bg-gl-blue text-white" : "bg-slate-100 hover:bg-slate-200")}
                      >
                        {l.label}
                      </Link>
                    ))}
                  </div>
                  <hr className="my-1 border-slate-200" />
                  {moreItems(() => setMenu(false))}
                  <hr className="my-1 border-slate-200" />
                </div>
                <p className="px-3 py-1 text-xs text-slate-500">
                  Signed in as {user.email} ({user.role})
                </p>
                <Link role="menuitem" href="/coach/account" onClick={() => setMenu(false)} className="block px-3 py-2 text-sm hover:bg-slate-100">
                  My account & password
                </Link>
                <Link role="menuitem" href="/" target="_blank" className="block px-3 py-2 text-sm hover:bg-slate-100">
                  Open public site ↗
                </Link>
                <button role="menuitem" type="button" onClick={signOut} className="block w-full px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50">
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
