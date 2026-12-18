"use client";
import { useEffect, useState } from "react";
import { Landscape } from "@/components/Landscape";
import { Game, type RoundResult } from "@/components/screens/Game";
import { Home } from "@/components/screens/Home";
import { Intro } from "@/components/screens/Intro";
import { Learn } from "@/components/screens/Learn";
import { Message } from "@/components/screens/Message";
import { Result, type ResultInfo } from "@/components/screens/Result";
import { Settings } from "@/components/screens/Settings";
import { piano } from "@/lib/audio";
import { CONFIG } from "@/lib/config";
import { KEY_ORDER, type KeyName } from "@/lib/music";
import { accuracy } from "@/lib/score";
import { T } from "@/lib/strings";
import { useProgress } from "@/store/progress";

type Screen =
  | { name: "intro" }
  | { name: "home" }
  | { name: "learn"; key: KeyName; from: "home" | "intro" | "result" }
  | { name: "game"; n: number }
  | { name: "result"; info: ResultInfo }
  | { name: "settings" }
  | { name: "welcome-back" }
  | { name: "thanks" };

/** 화면 흐름 (설계서 3장) */
export function App() {
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const sound = useProgress((s) => s.settings.sound);

  // 저장된 기록을 읽은 뒤에 첫 화면을 정함
  useEffect(() => {
    const decide = () => {
      const s = useProgress.getState();
      const back = s.touchOpen();
      if (!s.introSeen) setScreen({ name: "intro" });
      else if (back) setScreen({ name: "welcome-back" });
      else setScreen({ name: "home" });
      setReady(true);
    };
    if (useProgress.persist.hasHydrated()) decide();
    else return useProgress.persist.onFinishHydration(decide);
  }, []);

  useEffect(() => {
    piano.enabled = sound;
  }, [sound]);

  const home = () => setScreen({ name: "home" });
  const play = () => setScreen((s) => ({ name: "game", n: s.name === "game" ? s.n + 1 : Date.now() }));

  const onEnd = (r: RoundResult) => {
    const res = useProgress.getState().finishRound(r.tally);
    const s = useProgress.getState();
    const blockedByLearning =
      !res.newKey &&
      accuracy(r.tally) >= CONFIG.unlockAccuracy &&
      s.unlockedCount < KEY_ORDER.length &&
      KEY_ORDER.slice(0, s.unlockedCount).some((k) => !s.learnedKeys.includes(k));
    setScreen({ name: "result", info: { ...r, ...res, blockedByLearning } });
  };

  let body: React.ReactNode = null;
  if (!ready) body = <div className="flex h-full items-center justify-center text-[var(--muted)]">{T.loading}</div>;
  else
    switch (screen.name) {
      case "intro":
        body = (
          <Intro
            onDone={() => {
              useProgress.getState().markIntroSeen();
              setScreen({ name: "learn", key: "C", from: "intro" });
            }}
          />
        );
        break;
      case "home":
        body = (
          <Home
            onStart={play}
            onLearn={(k) => setScreen({ name: "learn", key: k, from: "home" })}
            onSettings={() => setScreen({ name: "settings" })}
          />
        );
        break;
      case "learn":
        body = <Learn key={screen.key} keyName={screen.key} onDone={home} onBack={home} />;
        break;
      case "game":
        body = <Game key={screen.n} onEnd={onEnd} onQuit={home} />;
        break;
      case "result":
        body = (
          <Result
            info={screen.info}
            onAgain={play}
            onHome={home}
            onLearn={(k) => setScreen({ name: "learn", key: k, from: "result" })}
            onNextStep={() => setScreen({ name: "thanks" })}
          />
        );
        break;
      case "settings":
        body = <Settings onBack={home} />;
        break;
      case "welcome-back":
        body = (
          <Message
            screen="welcome-back"
            title={T.welcomeBackTitle}
            body={T.welcomeBackBody}
            actions={[
              {
                label: `▶ ${T.start}`,
                primary: true,
                onClick: () => {
                  piano.unlock();
                  if (useProgress.getState().learnedKeys.length > 0) play();
                  else home();
                },
              },
              { label: T.home, onClick: home },
            ]}
          />
        );
        break;
      case "thanks":
        body = (
          <Message
            screen="next-step-thanks"
            title={T.thanksTitle}
            body={T.thanksBody}
            actions={[{ label: T.home, primary: true, onClick: home }]}
          />
        );
        break;
    }

  return <Landscape>{body}</Landscape>;
}
