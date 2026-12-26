"use client";

import { useId, useState, type FormEvent } from "react";
import { Button, Card, cx } from "@/components/ui";
import { api } from "@/lib/api-client";
import { hubHref } from "@/lib/hub/links";
import { CLASSROOM_KEY, type CoachSection } from "@/lib/hub/pages";
import { youTubeId } from "@/lib/text";
import { useToast } from "./CoachContext";
import { fieldClass, messageOf } from "./hubForm";
import { asInput } from "./sectionDraft";

/** Google Classroom's own front page: works for everyone, but it is not the team's class yet. */
const CLASSROOM_HOME = /^https:\/\/classroom\.google\.com\/?$/;
const NEW_GROUP = "new";

interface ToolProps {
  sections: CoachSection[];
  onSaved: (s: CoachSection) => void;
}

const labelClass = "mb-1 block text-sm font-semibold text-slate-900";
const BAD_ADDRESS = "This isn't a full web address. Copy it from the browser's address bar.";

function Problem({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} role="alert" className="mt-1 text-sm font-semibold text-red-800">
      {children}
    </p>
  );
}

/** The address behind the Google Classroom button on Home and Resources. */
export function ClassroomLink({ sections, onSaved }: ToolProps) {
  const id = useId();
  const toast = useToast();
  const section = sections.find((s) => s.page === "resources" && s.key === CLASSROOM_KEY) ?? null;
  const saved = section?.links[0]?.url ?? "";
  const [url, setUrl] = useState(saved);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = Boolean(section?.published && saved);

  async function save(e: FormEvent) {
    e.preventDefault();
    const address = hubHref(url);
    setBad(!address);
    if (!address) return;
    setBusy(true);
    try {
      const links = [{ label: section?.links[0]?.label || "Open Google Classroom", url: address }, ...(section?.links.slice(1) ?? [])];
      const r = section
        ? await api<{ section: CoachSection }>(`/api/pages/${section.id}`, { method: "PUT", body: { baseVersion: section.version, section: asInput(section, true, { links }) } })
        : await api<{ section: CoachSection }>("/api/pages", { body: { page: "resources", section: { title: "Google Classroom", links, published: true } } });
      onSaved(r.section);
      setUrl(r.section.links[0].url);
      toast({ tone: "success", message: "The Google Classroom button now opens this address." });
    } catch (err) {
      toast({ tone: "error", message: messageOf(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card as="div" className="p-4" data-testid="classroom-link">
      <form onSubmit={(e) => void save(e)} noValidate>
        <label htmlFor={id} className={labelClass}>
          Google Classroom
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id={id} className={fieldClass} aria-describedby={bad ? `${id}-e` : `${id}-h`} aria-invalid={bad || undefined} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://classroom.google.com/c/…" value={url} onChange={(e) => { setUrl(e.target.value); setBad(false); }} />
          <Button type="submit" variant="primary" className="h-11" disabled={busy || !url.trim() || (live && url.trim() === saved)}>
            Save link
          </Button>
        </div>
        {bad ? <Problem id={`${id}-e`}>{BAD_ADDRESS}</Problem> : null}
        <p id={`${id}-h`} className="mt-1.5 text-sm text-slate-700">
          {CLASSROOM_HOME.test(saved) ? "The button opens Google Classroom itself for now. Open the team's class, copy its address and paste it here. " : "The button on Home and Resources opens this address. "}
          Don&apos;t post the class code: this page is public.
        </p>
      </form>
    </Card>
  );
}

/** One line to put a link or a YouTube video on the Resources page. */
export function QuickAdd({ sections, onSaved }: ToolProps) {
  const id = useId();
  const toast = useToast();
  const groups = sections.filter((s) => s.page === "resources" && s.key !== CLASSROOM_KEY);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [group, setGroup] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const video = youTubeId(url);
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setProblem(null);
  };
  // A video goes with the other videos, a link with the first group of links, until the coach picks a place.
  const guess = (video ? groups.find((s) => s.videos.length) : groups.find((s) => s.links.length))?.id ?? NEW_GROUP;
  const where = picked && (picked === NEW_GROUP || groups.some((s) => s.id === picked)) ? picked : guess;
  const ready = Boolean(url.trim() && title.trim() && (where !== NEW_GROUP || group.trim()));

  async function put(section: CoachSection, body: ReturnType<typeof asInput>) {
    const r = await api<{ section: CoachSection }>(`/api/pages/${section.id}`, { method: "PUT", body: { baseVersion: section.version, section: body } });
    onSaved(r.section);
    return r.section;
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const address = hubHref(url);
    const target = groups.find((s) => s.id === where);
    const already = video ? target?.videos.some((v) => v.id === video) : target?.links.some((l) => l.url === address);
    setProblem(!address ? BAD_ADDRESS : already ? `“${target?.title}” already has this ${video ? "video" : "link"}.` : null);
    if (!ready || !address || already) return;
    setBusy(true);
    try {
      const link = { label: title.trim(), url: address };
      const clip = { title: title.trim(), url: address };
      if (target) {
        const now = asInput(target, true);
        // The newest video goes first; links keep the coach's order.
        const saved = await put(target, video ? { ...now, videos: [clip, ...now.videos] } : { ...now, links: [...now.links, link] });
        const undo = () =>
          put(saved, asInput(target, target.published)).then(
            () => toast({ message: `“${link.label}” is off the page again.` }),
            (err) => toast({ tone: "error", message: messageOf(err) }),
          );
        toast({ tone: "success", message: `Added to “${target.title}”. It's on the public site.`, action: { label: "Undo", onClick: () => void undo() } });
      } else {
        const r = await api<{ section: CoachSection }>("/api/pages", { body: { page: "resources", section: { title: group.trim(), ...(video ? { videos: [clip] } : { links: [link] }), published: true } } });
        onSaved(r.section);
        toast({ tone: "success", message: `Added to “${r.section.title}”. It's on the public site.` });
      }
      setUrl("");
      setTitle("");
      setGroup("");
      setPicked(null);
      document.getElementById(`${id}-url`)?.focus();
    } catch (err) {
      toast({ tone: "error", message: messageOf(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card as="div" className="p-4" data-testid="quick-add">
      <form onSubmit={(e) => void add(e)} noValidate className="space-y-3">
        <div>
          <label htmlFor={`${id}-url`} className={labelClass}>
            Add a link or a YouTube video
          </label>
          <input id={`${id}-url`} className={fieldClass} aria-describedby={problem ? `${id}-e` : undefined} aria-invalid={problem ? true : undefined} inputMode="url" autoCapitalize="none" autoCorrect="off" autoComplete="off" placeholder="Paste a web address" value={url} onChange={(e) => edit(setUrl)(e.target.value)} />
          {problem ? <Problem id={`${id}-e`}>{problem}</Problem> : null}
          {video && !problem ? <p className="mt-1 text-sm font-semibold text-emerald-800">YouTube video: it will play right on the page.</p> : null}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor={`${id}-title`} className={labelClass}>
              Title
            </label>
            <input id={`${id}-title`} className={fieldClass} maxLength={video ? 120 : 80} autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className={cx("min-w-0 sm:w-60", where === NEW_GROUP && "sm:w-44")}>
            <label htmlFor={`${id}-where`} className={labelClass}>
              Put it under
            </label>
            <select id={`${id}-where`} className={fieldClass} value={where} onChange={(e) => edit(setPicked)(e.target.value)}>
              {groups.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.published ? s.title : `${s.title} (not published yet)`}
                </option>
              ))}
              <option value={NEW_GROUP}>A new group…</option>
            </select>
          </div>
          {where === NEW_GROUP ? (
            <div className="min-w-0 sm:w-48">
              <label htmlFor={`${id}-group`} className={labelClass}>
                Name of the group
              </label>
              <input id={`${id}-group`} className={fieldClass} maxLength={120} autoComplete="off" placeholder="e.g. Footwork videos" value={group} onChange={(e) => setGroup(e.target.value)} />
            </div>
          ) : null}
          <Button type="submit" variant="primary" className="h-11" disabled={busy || !ready}>
            Add
          </Button>
        </div>
      </form>
    </Card>
  );
}
