"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import type { ZodError } from "zod";
import { Button, Notice, cx, inputClass } from "@/components/ui";
import type { HubLink } from "@/lib/hub/links";
import { ApiError } from "@/lib/api-client";

/** Form parts shared by the Team hub pages (Posts, Pages, Roster, Results). */

/** 16px text on phones, so iOS doesn't zoom in when a field gets focus. */
export const fieldClass = cx(inputClass, "min-h-11 text-base sm:text-sm");

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode }) {
  const id = useId();
  const describedBy = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold text-slate-900">
        {label}
      </label>
      {children({ id, "aria-describedby": describedBy || undefined, "aria-invalid": error ? true : undefined })}
      {hint ? (
        <p id={`${id}-h`} className="mt-1 text-sm text-slate-600">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-e`} className="mt-1 text-sm font-semibold text-red-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function LinksEditor({ links, onChange, max, errors, label = "Link buttons" }: { links: HubLink[]; onChange: (l: HubLink[]) => void; max: number; errors?: Record<string, string>; label?: string }) {
  const set = (i: number, patch: Partial<HubLink>) => onChange(links.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-slate-900">{label}</legend>
      {links.map((l, i) => {
        const err = errors?.[`links.${i}.label`] ?? errors?.[`links.${i}.url`];
        return (
          <div key={i} className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-2">
            <div className="flex flex-col gap-1.5 sm:flex-row">
              <input className={cx(fieldClass, "sm:max-w-56")} aria-label={`Link ${i + 1} label`} placeholder="Label" value={l.label} onChange={(e) => set(i, { label: e.target.value })} />
              <input className={fieldClass} aria-label={`Link ${i + 1} address`} placeholder="https://…" inputMode="url" autoCapitalize="none" autoCorrect="off" value={l.url} onChange={(e) => set(i, { url: e.target.value })} />
              <Button variant="ghost" aria-label={`Remove link ${i + 1}`} onClick={() => onChange(links.filter((_, n) => n !== i))}>
                Remove
              </Button>
            </div>
            {err ? <p className="text-sm font-semibold text-red-800">{err}</p> : null}
          </div>
        );
      })}
      {links.length < max ? (
        <Button size="sm" onClick={() => onChange([...links, { label: "", url: "" }])}>
          + Add a link
        </Button>
      ) : null}
    </fieldset>
  );
}

/** Field errors by path ("links.0.url") from a failed check. */
export function errorsByPath(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[i.path.join(".")] ??= i.message;
  return out;
}

/** Moves to the first marked field after a failed check. */
export const focusFirstError = () => window.setTimeout(() => document.querySelector<HTMLElement>('main [aria-invalid="true"], dialog[open] [aria-invalid="true"]')?.focus(), 0);

export const messageOf = (e: unknown): string => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

/** Someone else saved first: nothing was overwritten, and the typed text is still in the form. */
export function ConflictNotice({ message, onReload }: { message: string; onReload: () => void }) {
  return (
    <Notice tone="error" className="space-y-2">
      <p>{message} Your changes were not saved. Copy anything you want to keep, then load the latest version.</p>
      <Button size="sm" onClick={onReload}>
        Load the latest version
      </Button>
    </Notice>
  );
}

/** Asks before a tab with unsaved changes is closed. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}

export const confirmDiscard = (dirty: boolean) => !dirty || window.confirm("Leave without saving your changes?");

/** Copies text; when the browser refuses, shows it selected so it can be copied by hand. */
export function CopyButton({ text, label, variant = "secondary" }: { text: () => string; label: string; variant?: "primary" | "secondary" }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setState("copied");
      window.setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("manual");
    }
  }
  return (
    <>
      <Button variant={variant} onClick={() => void copy()}>
        <span aria-live="polite">{state === "copied" ? "Copied ✓" : label}</span>
      </Button>
      {state === "manual" ? <textarea readOnly autoFocus onFocus={(e) => e.target.select()} aria-label="Message to copy" className={cx(fieldClass, "basis-full")} rows={6} value={text()} /> : null}
    </>
  );
}

export function CoachPageHeader({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-prose">
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {children ? <p className="mt-0.5 text-sm text-slate-700">{children}</p> : null}
      </div>
      {action}
    </div>
  );
}

export const FORMAT_HINT = (
  <>
    <strong>**bold**</strong>, <em>*italic*</em>, a line starting with “- ” for a list, a blank line for a new paragraph.
  </>
);
