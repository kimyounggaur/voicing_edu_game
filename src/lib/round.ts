import { CONFIG, type Stage } from "./config";
import { isCorrect } from "./grade";
import type { Problem } from "./music";
import type { QuestionPicker } from "./picker";
import { applyOutcome, emptyTally, stageForCombo, type Outcome, type Tally } from "./score";

/**
 * 한 판의 진행 (설계서 4장, 14장)
 * 상태: 대기, 카운트다운, 문제 내는 중, 결과 안내 중, 일시정지, 끝
 * 시간은 매번 실제로 지난 시간(now)으로 다시 계산해서 밀리지 않게 함. now는 밀리초.
 */
export type Phase = "idle" | "countdown" | "question" | "feedback" | "paused" | "ended";

export interface AnswerEvent {
  problem: Problem;
  outcome: Outcome;
  points: number;
  comboAfter: number;
}

export interface RoundView {
  phase: Phase;
  countdownLeft: number; // 초 (올림 전)
  timeLeft: number; // 한 판 남은 초
  questionTimeLeft: number; // 문제 남은 초
  stage: Stage;
  problem: Problem | null;
  pressed: number[];
  feedback: null | { correct: boolean; outcome: Outcome["kind"]; problem: Problem; pressed: number[] };
  tally: Tally;
  wrongIds: string[];
}

export class Round {
  phase: Phase = "idle";
  tally: Tally = emptyTally();
  problem: Problem | null = null;
  pressed: number[] = [];
  stage: Stage = stageForCombo(0);
  feedback: RoundView["feedback"] = null;
  /** 이번 판에서 틀린 문제 (결과 화면용, 순서 유지, 중복 없음) */
  wrongIds: string[] = [];

  private roundStarted = false;
  private elapsedBefore = 0; // 일시정지 전까지 흐른 한 판 시간 (ms)
  private runningSince: number | null = null; // 한 판 시계가 흐르기 시작한 시각
  private countdownEnd = 0;
  private questionStart = 0;
  private feedbackEnd = 0;

  constructor(
    private picker: QuestionPicker,
    private onAnswer: (e: AnswerEvent) => void,
    private grade: (problem: Problem, pressed: number[]) => boolean = isCorrect,
  ) {}

  start(now: number): void {
    if (this.phase !== "idle") return;
    this.beginCountdown(now);
  }

  private beginCountdown(now: number) {
    this.phase = "countdown";
    this.countdownEnd = now + CONFIG.countdownSeconds * 1000;
    this.problem = null;
    this.pressed = [];
    this.feedback = null;
  }

  roundElapsedMs(now: number): number {
    return this.elapsedBefore + (this.runningSince !== null ? now - this.runningSince : 0);
  }

  timeLeft(now: number): number {
    return Math.max(0, CONFIG.roundSeconds - this.roundElapsedMs(now) / 1000);
  }

  private issue(now: number) {
    this.stage = stageForCombo(this.tally.combo);
    this.problem = this.picker.next();
    this.pressed = [];
    this.feedback = null;
    this.questionStart = now;
    this.phase = "question";
  }

  private end(now: number) {
    if (this.runningSince !== null) {
      this.elapsedBefore += now - this.runningSince;
      this.runningSince = null;
    }
    this.phase = "ended";
    this.problem = null; // 풀던 문제는 채점하지 않음
    this.pressed = [];
    this.feedback = null;
  }

  /** 화면이 새로 그려질 때마다 부름 */
  tick(now: number): void {
    switch (this.phase) {
      case "countdown":
        if (now >= this.countdownEnd) {
          if (!this.roundStarted) this.roundStarted = true;
          this.runningSince = this.countdownEnd;
          this.issue(this.countdownEnd);
          this.tick(now);
        }
        return;
      case "question": {
        const endAt = this.endTime();
        const limitAt = this.questionStart + this.stage.limitSeconds * 1000;
        if (endAt <= limitAt && now >= endAt) return this.end(endAt);
        if (now >= limitAt) {
          this.resolve({ kind: "timeout" }, limitAt);
          this.tick(now);
        }
        return;
      }
      case "feedback": {
        const endAt = this.endTime();
        if (endAt <= this.feedbackEnd && now >= endAt) return this.end(endAt);
        if (now >= this.feedbackEnd) {
          this.issue(this.feedbackEnd);
          this.tick(now);
        }
        return;
      }
      default:
        return;
    }
  }

  /** 한 판이 끝나는 시각 */
  private endTime(): number {
    const remaining = CONFIG.roundSeconds * 1000 - this.elapsedBefore;
    return (this.runningSince ?? 0) + remaining;
  }

  /** 건반 누르기: 켜져 있으면 끄고, 아니면 켬. 세 번째가 켜지는 순간 채점 */
  press(midi: number, now: number): void {
    this.tick(now);
    if (this.phase !== "question" || !this.problem) return;
    const i = this.pressed.indexOf(midi);
    if (i >= 0) {
      this.pressed = this.pressed.filter((m) => m !== midi);
      return;
    }
    this.pressed = [...this.pressed, midi];
    if (this.pressed.length === 3) {
      const ok = this.grade(this.problem, this.pressed);
      this.resolve(ok ? { kind: "correct", elapsedSeconds: (now - this.questionStart) / 1000 } : { kind: "wrong" }, now);
    }
  }

  private resolve(outcome: Outcome, at: number) {
    const problem = this.problem!;
    const before = this.tally.score;
    this.tally = applyOutcome(this.tally, this.stage, outcome);
    const correct = outcome.kind === "correct";
    this.picker.report(problem.id, correct);
    if (!correct && !this.wrongIds.includes(problem.id)) this.wrongIds.push(problem.id);
    this.feedback = { correct, outcome: outcome.kind, problem, pressed: [...this.pressed] };
    this.phase = "feedback";
    this.feedbackEnd = at + (correct ? CONFIG.correctFeedbackSeconds : CONFIG.wrongFeedbackSeconds) * 1000;
    this.onAnswer({ problem, outcome, points: this.tally.score - before, comboAfter: this.tally.combo });
  }

  /** 일시정지: 두 시간이 모두 멈추고 문제를 가림. 풀던 문제는 기록하지 않음 */
  pause(now: number): void {
    this.tick(now);
    if (this.phase !== "question" && this.phase !== "feedback" && this.phase !== "countdown") return;
    if (this.runningSince !== null) {
      this.elapsedBefore += now - this.runningSince;
      this.runningSince = null;
    }
    this.phase = "paused";
    this.problem = null;
    this.pressed = [];
    this.feedback = null;
  }

  /** 다시 하기: 3, 2, 1을 센 뒤 새 문제 */
  resume(now: number): void {
    if (this.phase !== "paused") return;
    this.beginCountdown(now);
  }

  view(now: number): RoundView {
    return {
      phase: this.phase,
      countdownLeft: this.phase === "countdown" ? Math.max(0, (this.countdownEnd - now) / 1000) : 0,
      timeLeft: this.timeLeft(now),
      questionTimeLeft:
        this.phase === "question"
          ? Math.max(0, this.stage.limitSeconds - (now - this.questionStart) / 1000)
          : 0,
      stage: this.stage,
      problem: this.problem,
      pressed: this.pressed,
      feedback: this.feedback,
      tally: this.tally,
      wrongIds: this.wrongIds,
    };
  }
}
