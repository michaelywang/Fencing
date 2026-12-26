"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui";

interface NavItem {
  href: string;
  label: string;
  hint: string;
  /** Other addresses that belong to this item. */
  also?: string[];
  /** Under “More” on wide screens. */
  more?: true;
}

const ITEMS: NavItem[] = [
  { href: "/", label: "Home", hint: "What's next and what's new", also: ["/news"] },
  { href: "/schedule", label: "Schedule", hint: "Practices, meets and team events", also: ["/week", "/month", "/season", "/e/"] },
  { href: "/practices", label: "Practices", hint: "What we work on, theme by theme" },
  { href: "/injury-care", label: "Injury Care", hint: "Prevent injuries, and come back from one" },
  { href: "/resources", label: "Resources", hint: "Google Classroom, videos and useful links" },
  { href: "/results", label: "Results", hint: "Scores and season record" },
  { href: "/roster", label: "Roster", hint: "Fencers by weapon" },
  { href: "/learn", label: "Learn Fencing", hint: "The sport, explained from the start", more: true },
  { href: "/guide", label: "Team Guide", hint: "How the team runs", more: true },
  { href: "/life", label: "Team Life", hint: "Events, fundraising and spirit wear", more: true },
];

const barClass = (on: boolean) => cx("inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 font-display text-lg font-semibold tracking-wide", on ? "bg-white text-gl-blue" : "text-white hover:bg-white/10");

/** A button with a menu. The menu closes on a second tap, a tap elsewhere, Escape, or when the page changes. */
function NavMenu({ id, label, current, className, children }: { id: string; label: (open: boolean) => ReactNode; current: boolean; className?: string; children: (close: () => void) => ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedOn, setOpenedOn] = useState(pathname);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  if (open && openedOn !== pathname) setOpen(false);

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

  return (
    <div ref={ref} className={className}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpenedOn(pathname);
          setOpen((v) => !v);
        }}
        className={barClass(current)}
      >
        {label(open)}
      </button>
      {open ? children(() => setOpen(false)) : null}
    </div>
  );
}

/** Roster is listed only once a coach has published it. */
export function PublicNav({ showRoster }: { showRoster: boolean }) {
  const pathname = usePathname();
  const items = ITEMS.filter((i) => showRoster || i.href !== "/roster");
  const active = (i: NavItem) => (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)) || Boolean(i.also?.some((a) => pathname.startsWith(a)));

  const bar = (i: NavItem) => (
    <Link href={i.href} aria-current={active(i) ? "page" : undefined} className={barClass(active(i))}>
      {i.label}
    </Link>
  );
  const row = (i: NavItem, close: () => void) => (
    <li key={i.href}>
      <Link href={i.href} onClick={close} aria-current={active(i) ? "page" : undefined} className="flex min-h-12 items-center justify-between gap-3 rounded-md px-2 py-1.5 text-white hover:bg-white/10">
        <span>
          <span className={cx("inline-block font-display text-xl font-semibold leading-tight", active(i) && "mb-0.5 border-b-4 border-gl-red")}>{i.label}</span>
          <span className="block text-sm text-blue-100">{i.hint}</span>
        </span>
        <span aria-hidden className="text-blue-200">
          ›
        </span>
      </Link>
    </li>
  );

  return (
    <nav aria-label="Main" className="on-dark">
      <ul className="hidden gap-0.5 lg:flex">
        {items
          .filter((i) => !i.more)
          .map((i) => (
            <li key={i.href}>{bar(i)}</li>
          ))}
        <li>
          <NavMenu
            id="more-menu"
            className="relative"
            current={items.some((i) => i.more && active(i))}
            label={() => (
              <>
                More <span aria-hidden>▾</span>
              </>
            )}
          >
            {(close) => (
              <ul id="more-menu" className="absolute right-0 top-full z-40 mt-2 w-80 divide-y divide-white/15 rounded-b-lg border-b-4 border-gl-red bg-gl-blue-dark px-2 py-1 shadow-2xl">
                {items.filter((i) => i.more).map((i) => row(i, close))}
              </ul>
            )}
          </NavMenu>
        </li>
      </ul>
      <div className="flex items-center gap-0.5 lg:hidden">
        {/* The logo also links Home, so on the narrowest phones Home gives way. */}
        {items.slice(0, 2).map((i) => (
          <span key={i.href} className={i.href === "/" ? "max-[359px]:hidden" : undefined}>
            {bar(i)}
          </span>
        ))}
        <NavMenu
          id="site-menu"
          current={false}
          label={(open) => (
            <>
              Menu <span aria-hidden>{open ? "✕" : "☰"}</span>
            </>
          )}
        >
          {(close) => (
            <div id="site-menu" className="absolute inset-x-0 top-full z-40 max-h-[calc(100dvh-4rem)] overflow-y-auto border-b-4 border-gl-red bg-gl-blue-dark shadow-2xl">
              <ul className="mx-auto max-w-6xl divide-y divide-white/15 px-4 pb-3">{items.map((i) => row(i, close))}</ul>
            </div>
          )}
        </NavMenu>
      </div>
    </nav>
  );
}
