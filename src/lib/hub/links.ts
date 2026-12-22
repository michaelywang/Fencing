/**
 * Link buttons used by posts, results and page sections. An address is either
 * a page of this site ("/schedule", "/guide#practice") or an http(s)/mailto
 * link that passes `safeUrl`. Anything else is refused.
 */
import { z } from "zod";
import { line } from "../schemas";
import { safeUrl } from "../text";

const SITE_PATH = /^\/(?![/\\])[A-Za-z0-9\-._~/?#=&%]*$/;

export const isSitePath = (href: string): boolean => SITE_PATH.test(href);

/** Normalized address, or null when it is not an allowed one. */
export function hubHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return isSitePath(trimmed) ? trimmed : safeUrl(trimmed);
}

export interface HubLink {
  label: string;
  url: string;
}

export const hubUrl = z
  .string()
  .max(2000)
  .transform((raw, ctx) => {
    const url = hubHref(raw);
    if (!url) {
      ctx.addIssue({ code: "custom", message: raw.trim() ? `Use a full web address like https://… (got “${raw.slice(0, 60)}”)` : "Add the web address" });
      return z.NEVER;
    }
    return url;
  });

export const hubLinkSchema = z.object({ label: line(80).refine((s) => s.trim().length > 0, "Give each link a label"), url: hubUrl });
