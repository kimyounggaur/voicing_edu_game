"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { piano } from "@/lib/audio";

type Frame = { notes: readonly number[]; label: string; beat?: number };
/** One cancellable timeline, isolated from the student game clock. Muted playback still illustrates. */
export function useDemoPlayback() {
  const serial = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [frame, setFrame] = useState<Frame | null>(null);
  const clear = useCallback(() => {
    serial.current++;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    piano.cancel("result");
  }, []);
  const stop = useCallback(() => { clear(); setFrame(null); }, [clear]);
  useEffect(() => {
    const hidden = () => { if (document.hidden) stop(); };
    const pause = () => stop();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("voicing-pause", pause);
    return () => {
      clear();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("voicing-pause", pause);
    };
  }, [clear, stop]);

  const play = useCallback((frames: Frame[], intervalMs = 1000, repeat = false) => {
    stop();
    if (!frames.length) return;
    piano.unlock();
    const schedule = repeat ? [...frames, ...frames, ...frames] : frames;
    const run=serial.current;
    void piano.ready().then(()=>{
      if(run!==serial.current)return;
      const show = (next: Frame) => {
        if(run!==serial.current)return;
        setFrame(next);
        if (next.notes.length) piano.listenPrepared(null, next.notes, "result");
      };
      show(schedule[0]);
      schedule.slice(1).forEach((next, i) => {
        timers.current.push(setTimeout(() => show(next), intervalMs * (i + 1)));
      });
      timers.current.push(setTimeout(stop, intervalMs * schedule.length));
    });
  }, [stop]);
  return { frame, play, stop };
}
