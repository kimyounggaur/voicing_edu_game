"use client";
import { useEffect, useState } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { piano } from "@/lib/audio";
import { type Finger, notesForFingers } from "@/lib/fingers";
import { HOME_SCREEN_TIP } from "@/lib/strings";

const notes = [62, 65, 72];
const names = ["루트 D4", "3음 F4", "7음 C5"];
export function Intro({ onDone }: { onDone: () => void }) {
  const [fingers, setFingers] = useState<Finger[]>([]);
  const [notice,setNotice] = useState("");
  const count = notes.filter(m => fingers.some(f => f.midi === m)).length;
  const complete = count === 3 && fingers.length === 3;
  const [heard,setHeard] = useState(false);
  const play = () => { piano.unlock(); piano.listen(null, notes); setHeard(true); };
  const next = () => { piano.cancel(); onDone(); };
  const missing = notes.find(n => !fingers.some(f=>f.midi===n));
  const looks: Record<number, KeyLook> = {};
  if (missing !== undefined) looks[missing] = "guide";
  for (const f of fingers) looks[f.midi] = notes.includes(f.midi) ? "right" : "wrong";
  useEffect(() => () => { piano.cancel("learn"); piano.cancel("key"); }, []);
  return <section className="safe flex h-full min-h-0 flex-col gap-2" data-screen="intro">
    <header className="flex items-center justify-between gap-2">
      <div><span className="text-xs text-[var(--brass-2)]">보이싱 콤보 · 첫 체험</span><h1 className="text-xl font-bold">세 음으로 Dm7을 들어 볼까요?</h1></div>
      <button className="btn shrink-0" onClick={next}>바로 배우기 →</button>
    </header>
    <div className="panel flex flex-wrap items-center justify-between gap-2 p-3">
      <div className="min-w-0"><strong className="text-2xl text-[var(--brass-2)]">Dm7</strong><p aria-live="polite" className="text-sm">{complete ? "세 음이 한 코드가 되었어요. 이제 스스로 만들어 봐요." : `${names[notes.indexOf(missing ?? 62)]}을 짚어 보세요. (${count}/3)`}</p></div>
      <button className="btn" onClick={play}>{heard ? "다시 듣기" : "▶ 시범 듣기"}</button>
      <button className="btn" disabled={!complete} onClick={()=>{piano.unlock();piano.listen(null,notesForFingers(fingers));}}>내 코드 듣기</button>
      <button className="btn btn-primary" disabled={!complete} onClick={next}>C조 배우기</button>
    </div>
    {notice && <p role="status" className="text-xs">{notice}</p>}
    <div className="min-h-0 flex-1"><Keyboard labels="all" fingers={fingers} looks={looks}
      onFingersChange={(next,midi)=>{setFingers(next);setNotice("");if(midi!==undefined){piano.unlock();piano.play(midi);}}} onNotice={setNotice} /></div>
    <details className="shrink-0 text-xs text-[var(--muted)]"><summary>소리와 설치 안내</summary><p>{HOME_SCREEN_TIP}</p><p>소리를 끄더라도 체험할 수 있어요. 체험은 수료 기록에 포함되지 않아요.</p></details>
  </section>;
}
