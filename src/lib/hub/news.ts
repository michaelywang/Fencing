/** Schedule changes shown as news on Home (pure). Coaches never have to post them again. */
import { displayTitle } from "../practice";
import type { ISODate } from "../dates";
import type { ViewEvent } from "../view";

export const CHANGE_DAYS = 7;

export interface ScheduleChange {
  id: string;
  title: string;
  date: ISODate;
  /** What changed, e.g. "Bus departs 4:15 PM". */
  text: string;
  at: string;
  canceled: boolean;
}

/** "Updated from the official schedule: bus departs 4:15 PM" → "Bus departs 4:15 PM" */
export function changeText(notice: string): string {
  const t = notice.replace(/^\s*updated from the official schedule:\s*/i, "").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Changes to today's and later events from the last seven days, newest first. */
export function scheduleChanges(events: ReadonlyArray<ViewEvent & { publishedAt?: string }>, today: ISODate, now: Date): ScheduleChange[] {
  const since = now.getTime() - CHANGE_DAYS * 86_400_000;
  const recent = (at: string | undefined) => Boolean(at && Date.parse(at) >= since);
  const out: ScheduleChange[] = [];
  for (const e of events) {
    if (e.date < today) continue;
    const base = { id: e.id, title: displayTitle(e), date: e.date };
    if (e.status === "canceled") {
      if (recent(e.publishedAt)) out.push({ ...base, text: e.cancelReason ? `Canceled: ${e.cancelReason}` : "Canceled", at: e.publishedAt!, canceled: true });
    } else if (e.notice && recent(e.notice.at)) {
      out.push({ ...base, text: changeText(e.notice.text), at: e.notice.at, canceled: false });
    }
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
