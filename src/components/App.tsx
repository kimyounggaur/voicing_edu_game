"use client";
import { useEffect, useRef, useState } from "react";
import { Landscape } from "@/components/Landscape";
import { Game, type RoundResult } from "@/components/screens/Game";
import { Home } from "@/components/screens/Home";
import { Intro } from "@/components/screens/Intro";
import { Learn } from "@/components/screens/Learn";
import { Message } from "@/components/screens/Message";
import { Result, type ResultInfo } from "@/components/screens/Result";
import { Settings } from "@/components/screens/Settings";
import { piano } from "@/lib/audio";
import { KEY_ORDER, type KeyName } from "@/lib/music";
import { trackScreen, type TrackedScreen } from "@/lib/metrics";
import { T } from "@/lib/strings";
import { useProgress } from "@/store/progress";

type Screen =
  | { name: "intro" | "home" | "settings" | "welcome-back" | "thanks" | "recap-offer" }
  | { name: "learn"; key: KeyName; recap?: boolean; firstBb?: boolean }
  | { name: "game"; n: number }
  | { name: "result"; info: ResultInfo };

export function App() {
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: "home" });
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

  const home = () => { piano.cancel(); setScreen({ name: "home" }); };
  const learn = (key: KeyName, recap = false) => {
    const state = useProgress.getState();
    if (!KEY_ORDER.slice(0, state.unlockedCount).includes(key)) return;
    piano.cancel();
    piano.unlock();
    setScreen({ name: "learn", key, recap, firstBb: key === "B♭" && !state.learnedKeys.includes(key) && !state.revoiceSeen });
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
    case "home": body = <Home onStart={play} onLearn={learn} onRecap={() => learn("C", true)} onSettings={() => setScreen({ name: "settings" })} />; break;
    case "learn":
      body = <Learn key={screen.key + String(screen.recap)} keyName={screen.key} recap={screen.recap}
        onBack={home} onDone={() => {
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
    case "result": body = <Result info={screen.info} onAgain={play} onHome={home} onLearn={learn} onNextStep={() => setScreen({ name: "thanks" })} />; break;
    case "settings": body = <Settings onBack={home} />; break;
    case "welcome-back": body = <Message title={T.welcomeBackTitle} body={T.welcomeBackBody} actions={[
      { label: `▶ ${T.start}`, primary: true, onClick: play, disabled: !useProgress.getState().learnedKeys.length },
      { label: T.home, onClick: home },
    ]} />; break;
    case "thanks": body = <Message title={T.thanksTitle} body={T.thanksBody} actions={[{ label: T.home, primary: true, onClick: home }]} />; break;
  }
  return <Landscape>
    {body}
    {!storageAvailable && <div role="status" className="storage-warning">{T.storageUnavailable}</div>}
  </Landscape>;
}
