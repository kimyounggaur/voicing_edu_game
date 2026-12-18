import { CONFIG } from "./config";
import { KEY_ORDER, chordsForKey, type KeyName } from "./music";

/** 출현당 첫 판정만 반영하는 이음 통계. 모양과 옥타브는 키에 넣지 않는다. */
export interface LinkStat {
  appeared: number;
  onTime: number;
  shortestOnTime: number;
  streak: number;
  lastPlayed: string | null;
  inReview: boolean;
}

export type LinkStatsMap = Record<string, LinkStat>;
export type StatsMap = LinkStatsMap;
export interface LinkRecord {
  occurrence: number;
  link: { fromId: string; toId: string };
  onTime: boolean;
  shortest: boolean;
}

export const statLinkId = (fromId: string, toId: string) => `${fromId}→${toId}`;

export function emptyStat(): LinkStat {
  return { appeared: 0, onTime: 0, shortestOnTime: 0, streak: 0, lastPlayed: null, inReview: false };
}

/** A success between two other links still counts towards this link's streak. */
export function recordLink(prev: LinkStat | undefined, onTime: boolean, shortest: boolean, today: string): LinkStat {
  const s = prev ?? emptyStat();
  const streak = onTime ? s.streak + 1 : 0;
  return {
    appeared: s.appeared + 1,
    onTime: s.onTime + Number(onTime),
    shortestOnTime: s.shortestOnTime + Number(onTime && shortest),
    streak,
    lastPlayed: today,
    inReview: !onTime || (s.inReview && streak < CONFIG.reviewExitStreak),
  };
}

const CHORD_TRIPLES = KEY_ORDER.map(chordsForKey);
const VALID_LINKS = new Set(CHORD_TRIPLES.flatMap(([ii, v, i]) => [
  statLinkId(ii.id, v.id),
  statLinkId(v.id, i.id),
  ...CHORD_TRIPLES.map(([target]) => statLinkId(i.id, target.id)),
]));
export const isValidLinkId = (id: string) => VALID_LINKS.has(id);

/** One disposition per occurrence, chronologically, with abandoned successes discarded. */
export function foldLinkRecords(
  previous: LinkStatsMap,
  records: readonly LinkRecord[],
  abandoned: boolean,
  today: string,
): LinkStatsMap {
  const seen = new Set<number>();
  const next = { ...previous };
  for (const r of [...records].sort((a, b) => a.occurrence - b.occurrence)) {
    if (!Number.isSafeInteger(r.occurrence) || r.occurrence < 0 || seen.has(r.occurrence)) continue;
    const id = statLinkId(r.link.fromId, r.link.toId);
    if (!isValidLinkId(id)) continue;
    seen.add(r.occurrence);
    if (abandoned && r.onTime) continue;
    next[id] = recordLink(next[id], r.onTime, r.shortest, today);
  }
  return next;
}

/** Same-key returns cease to be scheduled after the user has studied two keys. */
export function retireSingleKeyReturns(stats: LinkStatsMap, learned: readonly KeyName[]): LinkStatsMap {
  if (learned.length < 2) return stats;
  let result = stats;
  for (const [ii, , i] of CHORD_TRIPLES) {
    const id = statLinkId(i.id, ii.id);
    if (result[id]?.inReview) result = { ...result, [id]: { ...result[id], inReview: false } };
  }
  return result;
}

export function localDate(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${String(d.getFullYear()).padStart(4, "0")}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Keep calendar dates rather than accepting Date's rollover of invalid days. */
export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
