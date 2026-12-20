"use client";
import { useEffect, useRef, useState } from "react";
import "@/components/studio/studio-motion.css";
import { Landscape } from "@/components/Landscape";
import { Game, type RoundResult } from "@/components/screens/Game";
import { Home } from "@/components/screens/Home";
import { Intro } from "@/components/screens/Intro";
import { Learn } from "@/components/screens/Learn";
import { Message } from "@/components/screens/Message";
import { Result, type ResultInfo } from "@/components/screens/Result";
import { Teacher } from "@/components/screens/Teacher";
import { Rulebook } from "@/components/screens/Rulebook";
import { PracticeReview } from "@/components/screens/Review";
import { useStudioPrefs } from "@/store/studioPrefs";
import type { LessonResume } from "@/lib/lessonResume";
import { Settings } from "@/components/screens/Settings";
import { piano } from "@/lib/audio";
import { KEY_ORDER, type KeyName } from "@/lib/music";
import { trackScreen, type TrackedScreen } from "@/lib/metrics";
import { T } from "@/lib/strings";
import { useProgress } from "@/store/progress";

type Screen =
  | { name: "intro" | "home" | "settings" | "welcome-back" | "thanks" | "recap-offer" | "teacher" | "rulebook" | "practice-review" }
  | { name: "learn"; key: KeyName; recap?: boolean; firstBb?: boolean; resume?: LessonResume | null }
  | { name: "game"; n: number }
  | { name: "result"; info: ResultInfo };

export function App() {
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const resume = useStudioPrefs(s => s.resume);
  const motion = useStudioPrefs(s => s.motion);
  const lessonInput = useStudioPrefs(s => s.lessonInput);
  const studioAvailable = useStudioPrefs(s => s.available);
  const [overlay, setOverlay] = useState<"rulebook"|"teacher"|null>(null);
  const rulebookRef = useRef<HTMLDivElement>(null);
  const rulebookOpener = useRef<HTMLElement | null>(null);
  const sound = useProgress((s) => s.settings.sound);
  const storageAvailable = useProgress((s) => s.storageAvailable);
  const decided = useRef(false);
  const lastScreen = useRef<Screen | null>(null);
  const serial = useRef(0);
  useEffect(() => {
    const decide = () => {
      if (decided.current) return;
      decided.current = true;
      const s = useProgress.getState();
      useStudioPrefs.getState().hydrate(s);
      const back = s.touchOpen();
      setScreen({ name: !s.introSeen ? "intro" : back ? "welcome-back" : "home" });
      setReady(true);
    };
    if (useProgress.persist.hasHydrated()) decide();
    else return useProgress.persist.onFinishHydration(decide);
  }, []);
  useEffect(() => { piano.enabled = sound; }, [sound]);
  useEffect(() => {
    if (!ready || lastScreen.current === screen) return;
    lastScreen.current = screen;
    const name = screen.name === "thanks" ? "next-step-thanks" : screen.name;
    if (["intro","game","result","welcome-back","next-step-thanks"].includes(name)) trackScreen(name as TrackedScreen);
  }, [ready, screen]);

  const closeOverlay = () => { piano.cancel(); setOverlay(null); requestAnimationFrame(() => rulebookOpener.current?.focus()); };
  const openOverlay = (view:"rulebook"|"teacher") => { rulebookOpener.current=document.activeElement as HTMLElement;piano.cancel();setOverlay(view); };
  useEffect(() => {
    if (overlay) rulebookRef.current?.querySelector<HTMLElement>("button")?.focus();
  }, [overlay]);
  const home = () => { piano.cancel(); setScreen({ name: "home" }); };
  const learn = (key: KeyName, recap = false, restart = false) => {
    const state = useProgress.getState();
    if (!KEY_ORDER.slice(0, state.unlockedCount).includes(key)) return;
    piano.cancel();
    piano.unlock();
    const canSave = !recap && !state.learnedKeys.includes(key);
    const saved = useStudioPrefs.getState().resume;
    if (canSave && (restart || saved?.key !== key)) useStudioPrefs.getState().checkpoint(null,state);
    setScreen({ name: "learn", key, recap, resume: canSave && !restart && saved?.key === key ? saved : null, firstBb: key === "B♭" && !state.learnedKeys.includes(key) && !state.revoiceSeen });
  };
  const play = () => {
    if (!useProgress.getState().learnedKeys.length) { home(); return; }
    piano.cancel(); piano.unlock();
    setScreen({ name: "game", n: ++serial.current });
  };
  const finish = (r: RoundResult) => {
    const result = useProgress.getState().finishRound(r);
    if (result.alreadySaved) return;
    if (!r.abandoned) setScreen({ name: "result", info: { ...r, ...result } });
    else home();
  };
  const skipRecap = () => { useProgress.getState().markRevoiceSeen(); home(); };

  let body: React.ReactNode;
  if (!ready) body = <div className="flex h-full items-center justify-center text-[var(--muted)]">{T.loading}</div>;
  else switch (screen.name) {
    case "intro": body = <Intro onDone={() => { useProgress.getState().markIntroSeen(); learn("C"); }} />; break;
    case "home": body = <Home onStart={play} onLearn={learn} onRecap={() => learn("C", true)} onSettings={() => setScreen({ name: "settings" })}
      onRulebook={() => setScreen({ name: "rulebook" })}
      onTeacher={() => setScreen({ name: "teacher" })}
      onReview={() => setScreen({ name: "practice-review" })}
      onResume={resume ? () => learn(resume.key) : undefined}
      resumeLabel={resume ? `${resume.key}조 ${resume.stepIndex + 1}단계 이어하기` : undefined}
      onRestartLesson={resume ? () => learn(resume.key,false,true) : undefined} />; break;
    case "learn":
      body = <Learn key={screen.key + String(screen.recap)} keyName={screen.key} recap={screen.recap}
        resume={screen.resume} lessonInput={lessonInput}
        onCheckpoint={screen.recap || useProgress.getState().learnedKeys.includes(screen.key) ? undefined : value => {
          const p = useProgress.getState(); useStudioPrefs.getState().checkpoint(value,p);
        }}
        onRulebook={() => openOverlay("rulebook")} onTeacher={() => openOverlay("teacher")}
        onBack={home} onDone={() => {
          if (!screen.recap && useProgress.getState().learnedKeys.includes(screen.key) && useStudioPrefs.getState().resume?.key === screen.key) useStudioPrefs.getState().checkpoint(null,useProgress.getState());
          if (screen.recap) skipRecap();
          else if (screen.firstBb && !useProgress.getState().revoiceSeen) setScreen({ name: "recap-offer" });
          else home();
        }} />;
      break;
    case "recap-offer":
      body = <Message title={T.recapTitle} body={T.recapBody} actions={[
        { label: T.recap, primary: true, onClick: () => learn("C", true) },
        { label: T.skip, onClick: skipRecap },
      ]}/>; break;
    case "game": body = <Game key={screen.n} onEnd={finish} onQuit={finish} />; break;
    case "result": body = <Result info={screen.info} onAgain={play} onHome={home} onLearn={learn} onNextStep={() => setScreen({ name: "thanks" })} onRulebook={() => openOverlay("rulebook")} />; break;
    case "teacher": body = <Teacher onBack={home} />; break;
    case "rulebook": body = <Rulebook onBack={home} />; break;
    case "practice-review": body = <PracticeReview onBack={home} />; break;
    case "settings": body = <Settings onBack={home} />; break;
    case "welcome-back": body = <Message title={T.welcomeBackTitle} body={T.welcomeBackBody} actions={[
      { label: `▶ ${T.start}`, primary: true, onClick: play, disabled: !useProgress.getState().learnedKeys.length },
      { label: T.home, onClick: home },
    ]} />; break;
    case "thanks": body = <Message title={T.thanksTitle} body={T.thanksBody} actions={[{ label: T.home, primary: true, onClick: home }]} />; break;
  }
  return <Landscape>
    <div data-studio-motion={motion} className="relative h-full w-full">
      <div className="h-full w-full" inert={!!overlay}>{body}</div>
      {overlay && <div role="dialog" aria-label={overlay==="rulebook"?"룰북":"교사용 시범"} aria-modal="true" className="absolute inset-0 z-40 bg-[var(--ink)]" ref={rulebookRef} onKeyDown={e => {
        if (e.key === "Escape") { e.preventDefault(); closeOverlay(); }
        if (e.key === "Tab") {
          const els = [...(rulebookRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),select:not([disabled]),a[href],[tabindex="0"]') ?? [])];
          if (e.shiftKey && document.activeElement === els[0]) { e.preventDefault(); els.at(-1)?.focus(); }
          else if (!e.shiftKey && document.activeElement === els.at(-1)) { e.preventDefault(); els[0]?.focus(); }
        }
      }}>{overlay==="rulebook"?<Rulebook onBack={closeOverlay} lessonKey={screen.name==="learn"?screen.key:undefined} />:<Teacher onBack={closeOverlay}/>}</div>}
      {!studioAvailable && storageAvailable && <div role="status" className="storage-warning">이 기기에서 새 진행을 저장할 수 없어요.</div>}
    </div>
    {!storageAvailable && <div role="status" className="storage-warning">{T.storageUnavailable}</div>}
  </Landscape>;
}
