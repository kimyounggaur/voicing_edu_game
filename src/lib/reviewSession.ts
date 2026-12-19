import { fingersForHand, notesForFingers, type Finger } from "./fingers";
import { judge, type GradeResult } from "./grade";
import { CHORDS_BY_ID, KEYBOARD_LOW, KEYBOARD_HIGH, chooseHint, normalizedHand, parFor, placements, type Chord, type Hand, type KeyName } from "./music";
import { eligibleKeys, possibleLinks, type ReviewMap } from "./picker";
import type { Miss } from "./round";
import { statLinkId } from "./stats";

type ReviewCommon = {
  readonly id: string;
  readonly target: Chord;
  readonly suggested: Hand;
};
export type ReviewProblem = ReviewCommon & (
  | { readonly kind: "round"; readonly source: Chord | null; readonly start: Hand | null;
      readonly original: readonly number[]; readonly firstBar: number; readonly occurrence: number }
  | { readonly kind: "practice"; readonly source: Chord; readonly start: Hand; readonly original: null }
);
export type ReviewPhase = "inspect" | "edit" | "retryHidden" | "done";
export interface ReviewSession {
  readonly problem: ReviewProblem;
  readonly phase: ReviewPhase;
  readonly draft: readonly Finger[];
  readonly grade: GradeResult | null;
}

const snapshot = (hand: Hand): Hand => Object.freeze([hand[0], hand[1], hand[2]] as const);

export function createRoundReview(roundId: string, miss: Miss): ReviewProblem | null {
  const target = CHORDS_BY_ID.get(miss.chordId);
  const source = miss.link && CHORDS_BY_ID.get(miss.link.fromId);
  if (!target || !judge(target, miss.suggested).ok) return null;
  if (miss.link && (miss.link.toId !== target.id || !source || !miss.fromHand || !judge(source, miss.fromHand).ok)) return null;
  const from = source ?? null;
  return {
    kind: "round", id: JSON.stringify([roundId, miss.occurrence]), occurrence: miss.occurrence, firstBar: miss.firstBar,
    target, source: from, start: from && miss.fromHand ? snapshot(miss.fromHand) : null,
    suggested: snapshot(miss.suggested),
    original: Object.freeze([...miss.attempted]),
  };
}

export function roundReviews(roundId: string, misses: readonly Miss[]): ReviewProblem[] {
  return [...misses].sort((a, b) => a.firstBar - b.firstBar || a.occurrence - b.occurrence)
    .flatMap(miss => { const problem = createRoundReview(roundId, miss); return problem ? [problem] : []; });
}

/** Home has no original hand: construct a deterministic, clearly labelled practice example. */
export function selectPracticeReviews(unlockedCount: number, learned: readonly KeyName[], stats: ReviewMap): ReviewProblem[] {
  const ids = possibleLinks(eligibleKeys(unlockedCount, learned)).filter(link => stats[statLinkId(link.fromId, link.toId)]?.inReview);
  ids.sort((a, b) => {
    const ai = statLinkId(a.fromId, a.toId), bi = statLinkId(b.fromId, b.toId);
    const ad = stats[ai]?.lastPlayed ?? "", bd = stats[bi]?.lastPlayed ?? "";
    return ad < bd ? -1 : ad > bd ? 1 : ai < bi ? -1 : ai > bi ? 1 : 0;
  });
  return ids.flatMap(link => {
    const source = CHORDS_BY_ID.get(link.fromId), target = CHORDS_BY_ID.get(link.toId);
    if (!source || !target) return [];
    const candidates = placements(source).map(p => p.notes)
      .sort((a,b) => parFor(a,target).cost - parFor(b,target).cost || a[0]-b[0] || a[1]-b[1] || a[2]-b[2]);
    const start = candidates[0];
    if (!start) return [];
    return [{ kind: "practice" as const, id: statLinkId(source.id,target.id), source, target,
      start: snapshot(start), suggested: snapshot(chooseHint(start, target)), original: null }];
  });
}
export function reviewTitle(problem: ReviewProblem): string {
  return problem.source ? `${problem.source.name} → ${problem.target.name}` : problem.target.name;
}
export function beginReview(problem: ReviewProblem): ReviewSession {
  return {problem, phase:"inspect", draft:fingersForHand(problem.original ?? problem.start ?? []),grade:null};
}
export function editReview(session: ReviewSession): ReviewSession {
  return {...session, phase:"edit", grade:null};
}
export function resetReview(session: ReviewSession, retryHidden = false): ReviewSession {
  const {problem} = session;
  return {
    ...session, phase:retryHidden ? "retryHidden" : "edit",
    draft:fingersForHand(retryHidden ? problem.start ?? [] : problem.original ?? problem.start ?? []),
    grade:null
  };
}
export function updateReviewDraft(session: ReviewSession, draft: readonly Finger[]): ReviewSession {
  if (session.phase !== "edit" && session.phase !== "retryHidden") return session;
  const notes = notesForFingers(draft);
  if (draft.length > 3 || new Set(draft.map(f=>f.id)).size !== draft.length || new Set(notes).size !== notes.length ||
      (notes.length === 3 && !normalizedHand(notes)) ||
      notes.some(n=>!Number.isInteger(n)||n<KEYBOARD_LOW||n>KEYBOARD_HIGH)) return session;
  return {...session, draft:draft.map(f=>({...f})), grade:null};
}
export function submitReview(session: ReviewSession): ReviewSession {
  if (session.phase !== "edit" && session.phase !== "retryHidden") return session;
  const grade = judge(session.problem.target, notesForFingers(session.draft), session.problem.start);
  return {...session, grade, phase:session.phase === "retryHidden" && grade.ok ? "done" : session.phase};
}
