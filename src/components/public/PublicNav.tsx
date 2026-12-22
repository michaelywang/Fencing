"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";

interface NavItem {
  href: string;
  label: string;
  hint: string;
  /** Other addresses that belong to this item. */
  also?: string[];
}

const ITEMS: NavItem[] = [
  { href: "/", label: "Home", hint: "What's next and what's new", also: ["/news"] },
  { href: "/schedule", label: "Schedule", hint: "Practices, meets and team events", also: ["/week", "/month", "/season", "/e/"] },
  { href: "/roster", label: "Roster", hint: "Fencers by weapon" },
  { href: "/results", label: "Results", hint: "Scores, season record and useful links" },
  { href: "/learn", label: "Learn Fencing", hint: "The sport, explained from the start" },
  { href: "/guide", label: "Team Guide", hint: "How the team runs" },
  { href: "/life", label: "Team Life", hint: "Events, fundraising and spirit wear" },
];

/** Roster is listed only once a coach has published it. */
export function PublicNav({ showRoster }: { showRoster: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedOn, setOpenedOn] = useState(pathname);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  if (open && openedOn !== pathname) setOpen(false); // following a link closes the menu
  const items = ITEMS.filter((i) => showRoster || i.href !== "/roster");
  const active = (i: NavItem) => (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)) || Boolean(i.also?.some((a) => pathname.startsWith(a)));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const bar = (i: NavItem) => (
    <Link
      href={i.href}
      aria-current={active(i) ? "page" : undefined}
      className={cx("inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-2.5 font-display text-lg font-semibold tracking-wide", active(i) ? "bg-white text-gl-blue" : "text-white hover:bg-white/10")}
    >
      {i.label}
    </Link>
  );

  return (
    <nav aria-label="Main" className="on-dark">
      <ul className="hidden gap-0.5 lg:flex">
        {items.map((i) => (
          <li key={i.href}>{bar(i)}</li>
        ))}
      </ul>
      <div ref={ref} className="flex items-center gap-0.5 lg:hidden">
        {items.slice(0, 2).map((i) => (
          <span key={i.href}>{bar(i)}</span>
        ))}
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => {
            setOpenedOn(pathname);
            setOpen((v) => !v);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 font-display text-lg font-semibold tracking-wide text-white hover:bg-white/10"
        >
          Menu <span aria-hidden>{open ? "✕" : "☰"}</span>
        </button>
        {open ? (
          <div id="site-menu" className="absolute inset-x-0 top-full z-40 border-b-4 border-gl-red bg-gl-blue-dark shadow-2xl">
            <ul className="mx-auto max-w-6xl divide-y divide-white/15 px-4 pb-3">
              {items.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} onClick={() => setOpen(false)} aria-current={active(i) ? "page" : undefined} className="flex min-h-14 items-center justify-between gap-3 rounded-md px-2 py-2 text-white hover:bg-white/10">
                    <span>
                      <span className={cx("block font-display text-xl font-semibold leading-tight", active(i) && "underline decoration-gl-red decoration-4 underline-offset-4")}>{i.label}</span>
                      <span className="block text-sm text-blue-100">{i.hint}</span>
                    </span>
                    <span aria-hidden className="text-blue-200">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </nav>
  );
}
