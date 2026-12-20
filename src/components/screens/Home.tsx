"use client";
import { useState } from "react";
import { isIOS } from "@/lib/audio";
import { StudioArt } from "@/components/studio/StudioArt";
import { CONFIG } from "@/lib/config";
import { KEY_ORDER, type KeyName } from "@/lib/music";
import { T } from "@/lib/strings";
import { useProgress } from "@/store/progress";
import { selectPracticeReviews } from "@/lib/reviewSession";

type HomeProps = {
  onStart: () => void;
  onLearn: (k: KeyName) => void;
  onRecap: () => void;
  onSettings: () => void;
  onRulebook?: () => void;
  onTeacher?: () => void;
  onResume?: () => void;
  resumeLabel?: string;
  onRestartLesson?: () => void;
  onReview?: () => void;
};

export function Home({ onStart, onLearn, onRecap, onSettings, onRulebook, onTeacher, onResume, resumeLabel, onRestartLesson, onReview }: HomeProps) {
  const unlockedCount = useProgress((s) => s.unlockedCount);
  const learned = useProgress((s) => s.learnedKeys);
  const bestScore = useProgress((s) => s.bestScore);
  const bestCombo = useProgress((s) => s.bestCombo);
  const stats = useProgress((s) => s.stats);
  const rounds = useProgress((s) => s.roundsCompleted);
  const recent = useProgress((s) => s.recentRounds);
  const sound = useProgress((s) => s.settings.sound);
  const [expanded, setExpanded] = useState<"keys" | "records" | "review" | null>(null);
  const notLearned = KEY_ORDER.slice(0, unlockedCount).find((k) => !learned.includes(k));
  const canPlay = learned.length > 0;
  const reviewTotal = selectPracticeReviews(unlockedCount, learned, stats).length;
  const primaryLabel = onResume ? (resumeLabel || "수업 이어하기") : notLearned ? `${notLearned}조 배우기` : "3분 합주";
  const primaryAction = onResume ?? (notLearned ? () => onLearn(notLearned) : onStart);
  const toggle = (section: NonNullable<typeof expanded>) => setExpanded(x => x === section ? null : section);

  return <main className="safe studio-home flex h-full flex-col gap-2">
    <header className="studio-header flex shrink-0 items-center justify-between gap-2">
      <div className="min-w-0">
        <h1 className="studio-title">{T.appName}</h1>
        <p className="studio-subtitle text-[var(--muted)]">재즈 연습실 · {T.keysOpen(unlockedCount)}</p>
      </div>
      <nav aria-label="연습실 메뉴" className="flex shrink-0 items-center gap-1">
        {onTeacher && <button type="button" className="btn studio-header-button" onClick={onTeacher}>교사용 시범</button>}
        {onRulebook && <button type="button" className="btn studio-header-button" onClick={onRulebook}>룰북</button>}
        <button type="button" className="btn studio-header-button" onClick={onSettings}>설정</button>
      </nav>
    </header>

    <div className="studio-home-content min-h-0 flex-1 overflow-y-auto">
      <section className="studio-feature" aria-label="추천 연습">
        <div className="studio-record-stage" aria-hidden="true">
          <StudioArt />
        </div>
        <div className="studio-feature-copy">
          <p className="studio-feature-kicker">{onResume ? "미완료 수업" : notLearned ? "쉘 보이싱" : "80 BPM · 3분"}</p>
          {!onResume && <h2 className="studio-feature-heading">{notLearned ? <>{notLearned}<small> 장조</small></> : "ii–V–I"}</h2>}
          {!onResume && <p className="studio-feature-note">{notLearned ? "루트, 3음, 7음으로 두 가지 모양을 익혀요." : "밴드의 첫 박에 세 음을 이어 보세요."}</p>}
          <button type="button" className="btn btn-primary studio-primary" onClick={primaryAction}>{primaryLabel}<span aria-hidden="true">→</span></button>
          <div className="studio-secondary">
            {onResume && onRestartLesson && <button type="button" className="btn" onClick={onRestartLesson}>처음부터</button>}
            {(notLearned || onResume) && canPlay && <button type="button" className="btn" onClick={onStart}>3분 합주</button>}
            {!canPlay && !onResume && onTeacher && <button type="button" className="btn" onClick={onTeacher}>시범 듣기</button>}
            {!notLearned && !onResume && reviewTotal > 0 && <button type="button" className="btn" onClick={onReview ?? (() => toggle("review"))}>복습할 이음 {reviewTotal}개</button>}
          </div>
          {sound && rounds === 0 && isIOS() && <p className="text-xs text-[var(--muted)]">{T.muteHint}</p>}
        </div>
      </section>
      <aside className="studio-home-library">
        <div className="studio-drawer-buttons">
          <button type="button" aria-expanded={expanded === "keys"} aria-controls="studio-keys" className="btn" onClick={() => toggle("keys")}>전체 조 <span>{learned.length}/12</span><span aria-hidden="true">{expanded === "keys" ? "−" : "+"}</span></button>
          <button type="button" aria-expanded={expanded === "records"} aria-controls="studio-records" className="btn" onClick={() => toggle("records")}>내 기록<span aria-hidden="true">{expanded === "records" ? "−" : "+"}</span></button>
          {reviewTotal > 0 && (notLearned || onResume) && <button type="button" className="btn" aria-expanded={onReview ? undefined : expanded === "review"} aria-controls={onReview ? undefined : "studio-review"} onClick={onReview ?? (() => toggle("review"))}>복습할 이음 {reviewTotal}개<span aria-hidden="true">→</span></button>}
          {learned.includes("B♭") && <button type="button" className="btn" onClick={onRecap}>{T.recap}<span aria-hidden="true">→</span></button>}
        </div>
        {expanded === "keys" && <section className="studio-drawer panel" id="studio-keys">
          <p className="text-xs text-[var(--muted)]">{T.keysHint} {unlockedCount < 12 && T.needMore(Math.round(CONFIG.unlockAccuracy * 100))}</p>
          {onResume && <p className="text-xs text-[var(--studio-brass)]">이어하기는 마지막 수업 한 개만 남아요.</p>}
          <div className="studio-key-shelf">
            {KEY_ORDER.map((k,i) => {
              const open=i<unlockedCount, done=learned.includes(k);
              return <button key={k} type="button" disabled={!open} onClick={() => onLearn(k)}
                className={`studio-key-jacket ${done ? "is-learned" : open ? "is-open" : ""}`}
                style={{backgroundImage:`linear-gradient(180deg, #0e1b20bf, #0e1b20ed), url("./studio-assets/thumbs/cover_${k.replace("♭","b")}.png")`}}
                aria-label={`${k}조 ${open ? done ? "배움" : "열림" : "잠김"}`}>
                <span className="studio-jacket-name">{k}</span>
                <span className="text-xs">{!open ? "잠김" : done ? "✓ 배움" : "열림"}</span>
              </button>;
            })}
          </div>
        </section>}
        {expanded === "records" && <section className="studio-drawer panel" id="studio-records">
          <div className="grid grid-cols-2 gap-2">
            <div><p className="text-xs text-[var(--muted)]">{T.bestScore}</p><strong className="text-xl tabular-nums">{bestScore.toLocaleString("ko-KR")}</strong></div>
            <div><p className="text-xs text-[var(--muted)]">{T.bestCombo}</p><strong className="text-xl tabular-nums">{bestCombo.toLocaleString("ko-KR")}</strong></div>
          </div>
          {recent.length > 0 ? <ul className="studio-history">{recent.slice(0,5).map((r,i) => <li key={`${r.date}-${i}`}><span>{r.date}</span><span>{r.score.toLocaleString("ko-KR")}점 · {Math.round(r.accuracy*100)}%</span></li>)}</ul> : <p className="text-sm">합주를 완주하면 기록이 나타나요.</p>}
          <p className="text-xs text-[var(--muted)]">기록은 이 브라우저에만 저장돼요. 설정에서 전체 기록을 지울 수 있어요.</p>
          <button className="btn" type="button" onClick={onSettings}>기록 관리</button>
        </section>}
        {expanded === "review" && <section className="studio-drawer panel" id="studio-review">
          <p className="text-sm">복습 대상인 이음은 다음 합주에서 먼저 나와요.</p>
          <ul className="studio-history">{Object.entries(stats).filter(([,stat])=>stat.inReview).map(([id])=><li key={id}>{id.replace("→"," → ")}</li>)}</ul>
          <button type="button" className="btn" onClick={onStart} disabled={!canPlay}>합주에서 복습</button>
        </section>}
      </aside>
    </div>
  </main>;
}
