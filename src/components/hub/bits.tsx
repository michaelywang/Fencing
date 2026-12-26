import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink } from "@/components/RichText";
import { cx } from "@/components/ui";
import { hubHref, isSitePath, type HubLink } from "@/lib/hub/links";

/** Page title of the public site. */
export function PageTitle({ eyebrow, title, children, action }: { eyebrow?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b-2 border-slate-200 pb-3">
      <div className="min-w-0 border-l-[6px] border-gl-red pl-3">
        {eyebrow ? <p className="font-display text-base font-semibold uppercase tracking-wide text-gl-red">{eyebrow}</p> : null}
        <h1 className="font-display text-4xl font-bold uppercase leading-none tracking-tight text-gl-blue sm:text-5xl">{title}</h1>
        {children ? <div className="mt-2 max-w-prose text-base text-slate-700">{children}</div> : null}
      </div>
      {action}
    </div>
  );
}

export function SectionTitle({ id, children, action }: { id?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="font-display text-2xl font-bold uppercase leading-tight tracking-tight text-gl-blue">
        {children}
      </h2>
      {action}
    </div>
  );
}

export const textLinkClass = "font-semibold text-gl-blue underline underline-offset-2 hover:text-gl-blue-dark";

const BUTTON = {
  primary: "bg-gl-blue text-white hover:bg-gl-blue-dark border-gl-blue",
  accent: "bg-gl-red text-white hover:bg-gl-red-dark border-gl-red",
  outline: "bg-white text-gl-blue hover:bg-gl-blue-soft border-gl-blue",
  onDark: "bg-white text-gl-blue hover:bg-gl-blue-soft border-white",
} as const;

export const hubButtonClass = (variant: keyof typeof BUTTON = "outline", extra?: string) =>
  cx("inline-flex min-h-11 max-w-full items-center justify-center gap-1.5 rounded-md border-2 px-4 py-2 text-center text-sm font-bold leading-tight", BUTTON[variant], extra);

/** A link button to a page of this site, or to another site (new tab). Unsafe addresses render nothing. */
export function HubButton({ href, children, variant = "outline", className }: { href: string; children: ReactNode; variant?: keyof typeof BUTTON; className?: string }) {
  const url = hubHref(href);
  if (!url) return null;
  const cls = hubButtonClass(variant, className);
  if (isSitePath(url)) return <Link href={url} className={cls}>{children}</Link>;
  return (
    <ExternalLink href={url} className={cls}>
      {children}
      <span aria-hidden>↗</span>
    </ExternalLink>
  );
}

/** More links than this read better as a list than as a row of buttons. */
const MANY_LINKS = 3;

export function LinkButtons({ links }: { links: readonly HubLink[] }) {
  if (!links.length) return null;
  if (links.length > MANY_LINKS) return <LinkList links={links} />;
  return (
    <ul className="flex flex-wrap gap-2">
      {links.map((l, i) => (
        <li key={i} className="max-w-full">
          <HubButton href={l.url}>{l.label}</HubButton>
        </li>
      ))}
    </ul>
  );
}

/** Links as rows, each with the website it goes to. */
export function LinkList({ links }: { links: readonly HubLink[] }) {
  const row = "flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-base font-semibold leading-snug text-gl-blue hover:bg-gl-blue-soft";
  return (
    <ul className="divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200">
      {links.map((l, i) => {
        const url = hubHref(l.url);
        if (!url) return null;
        return (
          <li key={i}>
            {isSitePath(url) ? (
              <Link href={url} className={row}>
                {l.label} <span aria-hidden>›</span>
              </Link>
            ) : (
              <ExternalLink href={url} className={row}>
                <span className="min-w-0">
                  {l.label}
                  <span className="block truncate text-sm font-normal text-slate-600">{siteName(url)}</span>
                </span>
                <span aria-hidden>↗</span>
              </ExternalLink>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "njsiaa.org" for https://www.njsiaa.org/sports/fencing */
function siteName(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname ? u.hostname.replace(/^www\./, "") : u.pathname;
  } catch {
    return "";
  }
}

/** Link tabs (each tab is its own address). */
export function LinkTabs({ label, tabs }: { label: string; tabs: Array<{ href: string; label: string; active: boolean }> }) {
  return (
    <nav aria-label={label} className="no-print">
      <ul className="flex gap-1 border-b-2 border-slate-200">
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={cx(
                "-mb-0.5 inline-flex min-h-11 items-center border-b-4 px-3 font-display text-lg font-semibold uppercase tracking-wide sm:px-4",
                t.active ? "border-gl-red text-gl-blue" : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Filter pills (links, so a filtered view can be shared). */
export function FilterPills({ label, options }: { label: string; options: Array<{ href: string; label: string; active: boolean }> }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Link
          key={o.label}
          href={o.href}
          scroll={false}
          aria-current={o.active ? "true" : undefined}
          className={cx("inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-semibold", o.active ? "border-gl-blue bg-gl-blue text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50")}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-base text-slate-700">{children}</p>;
}
