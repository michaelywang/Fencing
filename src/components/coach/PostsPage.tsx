"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Notice, cx } from "@/components/ui";
import { PostView } from "@/components/hub/PostView";
import { api, ApiError } from "@/lib/api-client";
import { addDays, formatClock, formatDateMedium, formatTimestamp } from "@/lib/dates";
import {
  DEFAULT_HOME_DAYS,
  POST_FROM,
  POST_FROM_LABEL,
  POST_SECTIONS,
  POST_SECTION_LABEL,
  POST_STATUS_LABEL,
  RESPONSE_KINDS,
  RESPONSE_LABEL,
  copyMessage,
  homeUntilDate,
  isOnHome,
  isUrgentNow,
  postInputSchema,
  urgentEnd,
  type PostFrom,
  type PostInput,
  type PostSection,
  type PostStatus,
  type PublicPost,
  type ResponseKind,
} from "@/lib/hub/posts";
import type { HubLink } from "@/lib/hub/links";
import type { CoachPost, LinkableEvent } from "@/server/services/posts";
import { useCoach, useToast } from "./CoachContext";
import { CoachPageHeader, ConflictNotice, CopyButton, FORMAT_HINT, Field, LinksEditor, confirmDiscard, errorsByPath, fieldClass, focusFirstError, messageOf, useUnsavedWarning } from "./hubForm";

interface Draft {
  title: string;
  message: string;
  from: PostFrom;
  section: PostSection;
  eventId: string;
  links: HubLink[];
  asks: boolean;
  responseKind: ResponseKind;
  responseUrl: string;
  respondBy: string;
  outcome: string;
  urgent: boolean;
  urgentDate: string;
  urgentTime: string;
  homeUntil: string;
}

function toDraft(p: CoachPost | null, today: string): Draft {
  return {
    title: p?.title ?? "",
    message: p?.message ?? "",
    from: p?.from ?? "coaches",
    section: p?.section ?? "news",
    eventId: p?.eventId ?? "",
    links: p?.links ?? [],
    asks: Boolean(p?.response),
    responseKind: p?.response?.kind ?? "rsvp",
    responseUrl: p?.response?.url ?? "",
    respondBy: p?.response?.respondBy ?? "",
    outcome: p?.outcome ?? "",
    urgent: Boolean(p?.urgentUntil),
    urgentDate: p?.urgentUntil?.date ?? today,
    urgentTime: p?.urgentUntil?.time ?? "23:59",
    homeUntil: p?.homeUntil ?? "",
  };
}

const toInput = (d: Draft) => ({
  title: d.title,
  message: d.message,
  from: d.from,
  section: d.section,
  eventId: d.eventId || null,
  links: d.links.filter((l) => l.label.trim() || l.url.trim()),
  response: d.asks ? { kind: d.responseKind, url: d.responseUrl, respondBy: d.respondBy } : null,
  outcome: d.outcome,
  urgentUntil: d.urgent ? { date: d.urgentDate, time: d.urgentTime } : null,
  homeUntil: d.homeUntil || null,
});

const postUrl = (id: string) => `${window.location.origin}/news/${id}`;

type View = { mode: "list" } | { mode: "edit"; post: CoachPost | null } | { mode: "done"; post: CoachPost };

/** Posts: write, preview, publish, copy the message. Phone first. */
export function PostsPage({ posts, events }: { posts: CoachPost[]; events: LinkableEvent[] }) {
  const { settings, today } = useCoach();
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState<View>({ mode: "list" });
  const [busy, setBusy] = useState<string | null>(null);
  const go = (v: View) => {
    setView(v);
    window.scrollTo({ top: 0 });
  };

  async function setStatus(p: CoachPost, status: PostStatus) {
    setBusy(p.id);
    try {
      await api(`/api/posts/${p.id}`, { method: "PUT", body: { baseVersion: p.version, status } });
      toast({ tone: "success", message: status === "hidden" ? "Hidden. Families can't see it any more." : "Published again." });
    } catch (e) {
      toast({ tone: "error", message: messageOf(e) });
    } finally {
      setBusy(null);
      router.refresh();
    }
  }
  async function removeDraft(p: CoachPost) {
    if (!window.confirm(`Delete the draft “${p.title}”?`)) return;
    try {
      await api(`/api/posts/${p.id}`, { method: "DELETE", body: { baseVersion: p.version } });
    } catch (e) {
      toast({ tone: "error", message: messageOf(e) });
    }
    router.refresh();
  }

  if (view.mode === "edit") {
    return (
      <PostEditor
        key={`${view.post?.id ?? "new"}-${view.post?.version ?? 0}`}
        post={view.post}
        events={events}
        onCancel={() => go({ mode: "list" })}
        onSaved={(post, published) => {
          router.refresh();
          go(published ? { mode: "done", post } : { mode: "list" });
        }}
        onReload={(post) => {
          router.refresh();
          go({ mode: "edit", post });
        }}
      />
    );
  }
  if (view.mode === "done") {
    return (
      <div className="mx-auto max-w-2xl space-y-4" data-testid="post-done">
        <h1 className="text-2xl font-bold text-slate-900">Published</h1>
        <p className="text-base text-slate-800">
          “{view.post.title}” is live. Copy the message to paste into Google Classroom or an email.
        </p>
        <pre className="whitespace-pre-wrap break-words rounded-lg border border-slate-300 bg-white p-4 font-sans text-base text-slate-900" data-testid="copy-text">
          {copyMessage(view.post, postUrl(view.post.id), today)}
        </pre>
        <div className="flex flex-wrap gap-2">
          <CopyButton variant="primary" label="Copy message" text={() => copyMessage(view.post, postUrl(view.post.id), today)} />
          <Link href={`/news/${view.post.id}`} target="_blank" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-gl-blue underline">
            Open the post ↗
          </Link>
          <Button variant="ghost" onClick={() => go({ mode: "list" })}>
            Back to posts
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <CoachPageHeader
        title="Posts"
        action={
          <Button variant="primary" onClick={() => go({ mode: "edit", post: null })}>
            New post
          </Button>
        }
      >
        Updates for families. Bus and start time changes from Athletics are already shown on Home, so you don&apos;t need to post those.
      </CoachPageHeader>
      {posts.length === 0 ? <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-base text-slate-700">No posts yet. A title and a message are enough for the first one.</p> : null}
      <ul className="space-y-2">
        {posts.map((p) => {
          const flags = [
            p.status === "published" && isUrgentNow({ urgentUntil: urgentEnd(p.urgentUntil, settings.timezone)?.toISOString() ?? null }, new Date()) ? `Urgent banner until ${formatDateMedium(p.urgentUntil!.date)}, ${p.urgentUntil!.time === "23:59" ? "end of day" : formatClock(p.urgentUntil!.time)}` : null,
            p.status === "published" ? (today <= p.homeUntilResolved ? `On Home until ${formatDateMedium(p.homeUntilResolved)}` : "No longer on Home") : null,
            p.response && !p.outcome ? `${RESPONSE_LABEL[p.response.kind]} by ${formatDateMedium(p.response.respondBy)}` : null,
            p.outcome ? "Outcome posted" : null,
          ].filter(Boolean);
          return (
            <li key={p.id}>
              <Card as="article" className="space-y-2 p-4" data-testid="coach-post">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 break-words text-lg font-bold leading-snug text-slate-900">{p.title}</h2>
                  <span className={cx("shrink-0 rounded px-2 py-1 text-xs font-bold", p.status === "published" ? "bg-emerald-100 text-emerald-900" : p.status === "draft" ? "bg-amber-100 text-amber-950" : "bg-slate-200 text-slate-800")}>{POST_STATUS_LABEL[p.status]}</span>
                </div>
                <p className="text-sm text-slate-700">
                  From {POST_FROM_LABEL[p.from]}
                  {p.section === "life" ? ` · ${POST_SECTION_LABEL.life}` : ""} ·{" "}
                  {p.publishedAt ? `Posted by ${p.publishedByName ?? "a coach"}, ${formatTimestamp(p.publishedAt, settings.timezone)}` : `Saved by ${p.updatedByName ?? "a coach"}, ${formatTimestamp(p.updatedAt, settings.timezone)}`}
                  {p.editedAt ? ` · Edited ${formatTimestamp(p.editedAt, settings.timezone)}` : ""}
                </p>
                {flags.length ? <p className="text-sm text-slate-700">{flags.join(" · ")}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => go({ mode: "edit", post: p })}>Edit</Button>
                  {p.status === "published" ? (
                    <>
                      <Button disabled={busy === p.id} onClick={() => void setStatus(p, "hidden")}>
                        Hide
                      </Button>
                      <CopyButton label="Copy message" text={() => copyMessage(p, postUrl(p.id), today)} />
                    </>
                  ) : null}
                  {p.status === "hidden" ? (
                    <Button disabled={busy === p.id} onClick={() => void setStatus(p, "published")}>
                      Publish again
                    </Button>
                  ) : null}
                  {p.status === "draft" ? (
                    <Button variant="danger" onClick={() => void removeDraft(p)}>
                      Delete draft
                    </Button>
                  ) : null}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PostEditor({ post, events, onCancel, onSaved, onReload }: { post: CoachPost | null; events: LinkableEvent[]; onCancel: () => void; onSaved: (p: CoachPost, published: boolean) => void; onReload: (p: CoachPost) => void }) {
  const { settings, today } = useCoach();
  const [start] = useState(() => toDraft(post, today));
  const [d, setD] = useState<Draft>(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<PostInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ message: string; latest: CoachPost | null } | null>(null);
  const dirty = JSON.stringify(d) !== JSON.stringify(start);
  useUnsavedWarning(dirty);
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const live = post?.status === "published";
  const err = (path: string) => errors[path];

  function check(): PostInput | null {
    const r = postInputSchema.safeParse(toInput(d));
    if (r.success) {
      setErrors({});
      return r.data;
    }
    const map = errorsByPath(r.error);
    if (map["response.respondBy"]) map["response.respondBy"] = "Choose a respond-by date";
    if (map["response.url"]) map["response.url"] = "Add the address of the form";
    setErrors(map);
    focusFirstError();
    return null;
  }

  function showPreview() {
    const input = check();
    if (!input) return;
    setPreview(input);
    window.scrollTo({ top: 0 });
  }

  async function save(status: PostStatus) {
    const input = check();
    if (!input) {
      setPreview(null);
      return;
    }
    setBusy(true);
    setError(null);
    // The API takes the same shape the form checks, so send what was typed.
    const body = { ...input, urgentUntil: input.urgentUntil };
    try {
      const r = post
        ? await api<{ post: CoachPost }>(`/api/posts/${post.id}`, { method: "PUT", body: { baseVersion: post.version, post: body, status } })
        : await api<{ post: CoachPost }>("/api/posts", { body: { post: body, status } });
      onSaved(r.post, status === "published" && post?.status !== "published");
    } catch (e) {
      if (e instanceof ApiError && e.isConflict) {
        setPreview(null);
        setConflict({ message: e.message, latest: (e.details as { post?: CoachPost } | null)?.post ?? null });
      } else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  if (preview) {
    const ev = events.find((e) => e.id === preview.eventId);
    const publishedOn = today;
    const shown: PublicPost = {
      id: post?.id ?? "preview",
      title: preview.title,
      message: preview.message,
      from: preview.from,
      section: preview.section,
      links: preview.links,
      response: preview.response,
      outcome: preview.outcome,
      urgentUntil: urgentEnd(preview.urgentUntil, settings.timezone)?.toISOString() ?? null,
      homeUntil: homeUntilDate({ homeUntil: preview.homeUntil, publishedOn, eventDate: ev?.date, respondBy: preview.response?.respondBy }),
      publishedAt: post?.publishedAt ?? new Date().toISOString(),
      updatedAt: live && dirty ? new Date().toISOString() : null,
      event: ev ? { id: ev.id, title: ev.title, date: ev.date } : null,
    };
    return (
      <div className="mx-auto max-w-2xl space-y-4" data-testid="post-preview">
        <h1 className="text-2xl font-bold text-slate-900">Preview</h1>
        {preview.urgentUntil ? (
          <p className="rounded-md bg-gl-red px-3 py-2 text-base font-bold text-white">
            Urgent banner on every page until {formatDateMedium(preview.urgentUntil.date)}, {preview.urgentUntil.time === "23:59" ? "end of day" : formatClock(preview.urgentUntil.time)}
          </p>
        ) : null}
        <PostView post={shown} timezone={settings.timezone} today={today} />
        <p className="text-sm text-slate-700">
          {isOnHome(shown, today) ? `Shows on Home until ${formatDateMedium(shown.homeUntil)}` : "Doesn't show on Home, because its end date has passed"}, and stays in News
          {preview.section === "life" ? " and Team Life" : ""}.
        </p>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy} onClick={() => void save(post?.status === "hidden" ? "hidden" : "published")}>
            {busy ? "Saving…" : live || post?.status === "hidden" ? "Save changes" : "Publish"}
          </Button>
          <Button disabled={busy} onClick={() => setPreview(null)}>
            Keep editing
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="mx-auto max-w-2xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        showPreview();
      }}
      noValidate
    >
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">{post ? "Edit post" : "New post"}</h1>
        <Button variant="ghost" onClick={() => confirmDiscard(dirty) && onCancel()}>
          Cancel
        </Button>
      </div>
      {conflict ? <ConflictNotice message={conflict.message} onReload={() => (conflict.latest ? onReload(conflict.latest) : onCancel())} /> : null}

      <Field label="Title" error={err("title")}>
        {(p) => <input {...p} className={fieldClass} maxLength={140} value={d.title} onChange={(e) => set({ title: e.target.value })} />}
      </Field>
      <Field label="Message" error={err("message")} hint={FORMAT_HINT}>
        {(p) => <textarea {...p} rows={7} className={fieldClass} value={d.message} onChange={(e) => set({ message: e.target.value })} />}
      </Field>
      <Field label="From">
        {(p) => (
          <select {...p} className={fieldClass} value={d.from} onChange={(e) => set({ from: e.target.value as PostFrom })}>
            {POST_FROM.map((f) => (
              <option key={f} value={f}>
                {POST_FROM_LABEL[f]}
              </option>
            ))}
          </select>
        )}
      </Field>

      {post?.response || post?.outcome ? (
        <Field label="Outcome" error={err("outcome")} hint="The result of the poll or sign-up. Adding it takes the post off “Needs a response”.">
          {(p) => <textarea {...p} rows={3} className={fieldClass} value={d.outcome} onChange={(e) => set({ outcome: e.target.value })} />}
        </Field>
      ) : null}

      <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <label className="flex min-h-11 items-center gap-3 text-base font-semibold text-slate-900">
          <input type="checkbox" className="h-5 w-5" checked={d.asks} onChange={(e) => set({ asks: e.target.checked })} />
          Families need to respond
        </label>
        {d.asks ? (
          <div className="space-y-3">
            <Field label="Button">
              {(p) => (
                <select {...p} className={fieldClass} value={d.responseKind} onChange={(e) => set({ responseKind: e.target.value as ResponseKind })}>
                  {RESPONSE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {RESPONSE_LABEL[k]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Link to the form" error={err("response.url")} hint="For example a Google Form. It opens in a new tab.">
              {(p) => <input {...p} className={fieldClass} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://…" value={d.responseUrl} onChange={(e) => set({ responseUrl: e.target.value })} />}
            </Field>
            <Field label="Respond by" error={err("response.respondBy")}>
              {(p) => <input {...p} type="date" className={fieldClass} value={d.respondBy} onChange={(e) => set({ respondBy: e.target.value })} />}
            </Field>
          </div>
        ) : null}
        <label className="flex min-h-11 items-center gap-3 text-base font-semibold text-slate-900">
          <input type="checkbox" className="h-5 w-5" checked={d.urgent} onChange={(e) => set({ urgent: e.target.checked })} />
          Urgent: show a banner on every page
        </label>
        {d.urgent ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Banner ends on" error={err("urgentUntil.date")}>
              {(p) => <input {...p} type="date" className={fieldClass} value={d.urgentDate} onChange={(e) => set({ urgentDate: e.target.value })} />}
            </Field>
            <Field label="At" error={err("urgentUntil.time")} hint="11:59 PM means the end of that day.">
              {(p) => <input {...p} type="time" className={fieldClass} value={d.urgentTime} onChange={(e) => set({ urgentTime: e.target.value })} />}
            </Field>
          </div>
        ) : null}
      </fieldset>

      <details className="rounded-lg border border-slate-200 bg-white p-4" open={Boolean(post && (post.links.length || post.eventId || post.section === "life" || post.homeUntil)) || undefined}>
        <summary className="flex min-h-11 items-center justify-between text-base font-semibold text-gl-blue">
          More options: event, links, Team Life <span aria-hidden>▾</span>
        </summary>
        <div className="mt-3 space-y-4">
          <Field label="Where it belongs">
            {(p) => (
              <select {...p} className={fieldClass} value={d.section} onChange={(e) => set({ section: e.target.value as PostSection })}>
                {POST_SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    {POST_SECTION_LABEL[s]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Linked event" hint="The post also shows on that event's page.">
            {(p) => (
              <select {...p} className={fieldClass} value={d.eventId} onChange={(e) => set({ eventId: e.target.value })}>
                <option value="">None</option>
                {d.eventId && !events.some((e) => e.id === d.eventId) ? <option value={d.eventId}>An earlier event</option> : null}
                {[...events.filter((e) => e.date >= today), ...events.filter((e) => e.date < today).reverse()].map((e) => (
                  <option key={e.id} value={e.id}>
                    {formatDateMedium(e.date)}: {e.title || (e.kind === "practice" ? "Practice" : "Event")}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <LinksEditor links={d.links} onChange={(links) => set({ links })} max={4} errors={errors} />
          <Field label="Show on Home until" error={err("homeUntil")} hint={`Leave blank for ${DEFAULT_HOME_DAYS} days, or until the linked event's date.`}>
            {(p) => <input {...p} type="date" min={post ? undefined : today} max={addDays(today, 365)} className={fieldClass} value={d.homeUntil} onChange={(e) => set({ homeUntil: e.target.value })} />}
          </Field>
        </div>
      </details>

      {Object.keys(errors).length ? <Notice tone="error">Check the marked fields: {Object.values(errors)[0]}.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2 pb-6">
        <Button type="submit" variant="primary" disabled={busy}>
          Preview
        </Button>
        {!post || post.status === "draft" ? (
          <Button disabled={busy} onClick={() => void save("draft")}>
            Save as draft
          </Button>
        ) : null}
      </div>
    </form>
  );
}
