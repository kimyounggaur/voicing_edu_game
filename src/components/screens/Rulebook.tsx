"use client";
import { useState } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { VoiceRibbon } from "@/components/VoiceRibbon";
import { voiceView } from "@/lib/voiceView";
import { fingersForHand, notesForFingers, type Finger } from "@/lib/fingers";
import { judge } from "@/lib/grade";
import { keyLabel, type KeyName } from "@/lib/music";
import { bookExamples, namedHand } from "@/lib/studioDemo";
import { piano } from "@/lib/audio";
import { useDemoPlayback } from "./useDemoPlayback";

const TITLES = ["세 음의 뼈대", "두 모양", "손을 남기기", "역할 바뀌기", "한 칸의 의미", "첫 박", "다시 짚기", "놓친 이음"] as const;
const LESSONS = [
  "루트·3음·7음으로 코드를 만들어요.",
  "루트 위 두 음의 순서가 달라져요.",
  "같은 건반은 다시 누르지 않아도 돼요.",
  "같은 음도 코드가 바뀌면 역할이 달라져요.",
  "옆 반음 한 번이 한 칸이에요.",
  "미리 준비하고 첫 박에 함께 울려요.",
  "출발 자리에 따라 다음 길이가 달라져요.",
  "틀린 음만 바꾸고 혼자 다시 이어요.",
] as const;

export function Rulebook({ onBack, lessonKey }: { onBack: () => void; lessonKey?: KeyName }) {
  const data = bookExamples(lessonKey);
  const [page, setPage] = useState(0);
  const [mode, setMode] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [edited, setEdited] = useState<Finger[]>(() => fingersForHand(data.wrong));
  const [exercise, setExercise] = useState<"fix" | "retry" | "done">("fix");
  const { frame, play, stop } = useDemoPlayback();
  const { first, second, farStart, far, closeStart, close, fifthMidi, wrong, stepFrom, stepTo, chromaticFrom, chromaticTo } = data;
  const common = first.common[0];
  const commonName = keyLabel(common, first.source);
  const commonRow = first.rows.find(row => row.sourceMidi === common)!;
  const looks: Record<number, KeyLook> = {};
  const marks: Record<number, string> = {};
  const firstName = first.source.name;
  const goalName = first.goal.name;
  let caption = "";
  let prompt = "";
  let answers: string[] = [];
  let correct = 0;
  const mark = (notes: readonly number[], look: KeyLook = "pressed") => { for (const n of notes) looks[n] = look; };
  const views: number[][] = [];
  const labels: string[] = [];

  switch (page) {
    case 0:
      mark(first.from); looks[fifthMidi] = "departed"; marks[fifthMidi] = "5음";
      marks[first.from[0]] = "R"; marks[first.from[1]] = "3음"; marks[first.from[2]] = "7음";
      caption = firstName + " · " + namedHand(first.from, first.source) + " · 5음 " + keyLabel(fifthMidi, first.source) + " 제외";
      prompt = "쉘 보이싱에서 제외된 음은?";
      answers = [keyLabel(first.from[1], first.source), keyLabel(fifthMidi, first.source), keyLabel(first.from[2], first.source)]; correct = 1;
      views.push([...first.from, fifthMidi], [...first.from]); labels.push("네 음", "세 음");
      break;
    case 1:
      mark(mode ? second.from : first.from);
      caption = "1–3–7: " + namedHand(first.from, first.source) + "  /  1–7–3: " + namedHand(second.from, second.source);
      prompt = "3음이 루트보다 12칸 이상 높은 모양은?";
      answers = ["1–3–7", "1–7–3"]; correct = 1;
      views.push([...first.from], [...second.from]); labels.push("1–3–7", "1–7–3");
      break;
    case 2:
    case 3:
      mark(mode ? first.to : first.from); looks[common] = "shared";
      marks[common] = (mode ? commonRow.targetRole : commonRow.sourceRole) + "음";
      caption = commonName + " 그대로 · " + commonRow.sourceRole + "음 → " + commonRow.targetRole + "음";
      prompt = page === 2 ? "두 코드에서 고정된 음은?" : goalName + "에서 " + commonName + "의 역할은?";
      answers = page === 2 ? [keyLabel(first.from[0], first.source), commonName, keyLabel(first.from[2], first.source)] : ["루트", "3음", "7음"];
      correct = page === 2 ? 1 : commonRow.targetRole === "3" ? 1 : 2;
      views.push([...first.from], [...first.to]); labels.push(firstName, goalName);
      break;
    case 4:
      mark(mode ? [chromaticFrom, chromaticTo] : [stepFrom, stepTo]);
      caption = keyLabel(stepFrom) + " → " + keyLabel(stepTo) + " : 한 칸 ↓  /  " + keyLabel(chromaticFrom) + " → " + keyLabel(chromaticTo) + " : 한 칸 ↑";
      prompt = keyLabel(stepFrom) + "에서 한 칸 아래의 건반은?"; answers = [keyLabel(stepTo), keyLabel(stepTo - 1), keyLabel(stepFrom + 2)]; correct = 0;
      views.push([stepFrom], [stepTo], [chromaticFrom], [chromaticTo]); labels.push("출발", "반음 아래", "출발", "반음 위");
      break;
    case 5:
      if (!frame || frame.beat === 1) mark(first.from);
      caption = firstName + " · 80 BPM / 네 박";
      prompt = "재생하고 첫 박에 맞춰 버튼을 누르세요.";
      views.push([...first.from], [], [], []); labels.push("첫 박", "두 번째 박", "세 번째 박", "네 번째 박");
      break;
    case 6: {
      const example = mode ? { start: closeStart, target: close } : { start: farStart, target: far };
      mark(example.start);
      caption = firstName + "의 다른 출발 위치 · " + far.cost + "칸 vs " + close.cost + "칸";
      prompt = "더 가까운 출발 이음은 어느 쪽인가요?";
      answers = [far.cost + "칸", close.cost + "칸"]; correct = 1;
      views.push([...example.start], [...example.target.hands[0]]); labels.push(firstName, goalName);
      break;
    }
    case 7:
      if (exercise === "fix") {
        mark(wrong); looks[wrong[2]] = "wrong";
        caption = "실제 예시: " + namedHand(wrong, first.goal) + " · 추천 예시: " + namedHand(first.to, first.goal);
        prompt = "틀린 음 하나만 옮기고 확인하세요.";
      } else {
        caption = firstName + " → " + goalName;
        prompt = exercise === "retry" ? "힌트 없이 출발 손부터 다시 이어 보세요." : "스스로 최단 이음에 성공했어요.";
      }
      // No answer or wrong-note highlighting while retrying.
      for (const k of Object.keys(looks)) delete looks[Number(k)];
      if (exercise === "fix") {
        for (const f of edited) looks[f.midi] = f.midi === wrong[2] ? "wrong" : "pressed";
        if (!edited.some(f => f.midi === wrong[2])) mark(notesForFingers(edited));
      }
      break;
  }
  const isPlaying = !!frame;
  if (frame) {
    for (const k of Object.keys(looks)) delete looks[Number(k)];
    for (const k of Object.keys(marks)) delete marks[Number(k)];
    mark(frame.notes);
  }

  function changePage(next: number) {
    stop(); setPage(next); setMode(0); setFeedback(""); setExercise("fix"); setEdited(fingersForHand(wrong));
  }
  function startDemo() {
    setFeedback("");
    if (page === 7 && exercise === "fix") {
      play([
        { notes: first.from, label: firstName },
        { notes: wrong, label: "실제 예시" },
        { notes: first.from, label: firstName },
        { notes: first.to, label: "추천 예시" },
      ], 900);
    } else if (page === 7) {
      play([{ notes: notesForFingers(edited), label: "현재 입력" }], 900);
    } else {
      play(views.map((notes, i) => ({ notes, label: labels[i], beat: page === 5 ? i + 1 : undefined })), page === 5 ? 750 : 900);
    }
  }
  function checkHand() {
    stop();
    const parsed = judge(first.goal, notesForFingers(edited), first.from);
    if (parsed.ok && parsed.kind === "ok.par") {
      if (exercise === "fix") {
        setFeedback("좋아요! 이제 출발 손부터 힌트 없이 다시 연결하세요.");
        setEdited(fingersForHand(first.from)); setExercise("retry");
      } else {
        setFeedback("맞았어요. 최단 거리 " + parsed.cost + "칸!"); setExercise("done");
      }
    } else setFeedback("루트·3음·7음과 두 윗음의 이동을 다시 확인하세요.");
  }

  return <section data-screen="rulebook" className="safe flex h-full min-h-0 flex-col gap-1 overflow-hidden">
    <header className="flex shrink-0 items-center justify-between gap-1">
      <button type="button" className="btn !px-3" onClick={() => { stop(); onBack(); }}>← 닫기</button>
      <h1 className="text-lg font-bold text-[var(--brass-2)]">롤북 <span className="text-sm text-[var(--muted)]">{page + 1}/8</span></h1>
      <div className="flex gap-1">
        <button type="button" className="btn !px-3" disabled={page === 0} onClick={() => changePage(page - 1)}>이전</button>
        <button type="button" className="btn !px-3" disabled={page === 7} onClick={() => changePage(page + 1)}>다음</button>
      </div>
    </header>
    <nav aria-label="롤북 목차" className="flex min-h-11 shrink-0 gap-1 overflow-x-auto">
      {TITLES.map((title, i) => <button type="button" key={title} aria-current={i === page ? "page" : undefined} className={"btn shrink-0 !px-3 text-xs " + (i === page ? "btn-primary" : "")} onClick={() => changePage(i)}>{title}</button>)}
    </nav>
    <div className="flex min-h-0 flex-1 gap-2">
      <div className="panel min-h-0 flex-[3] space-y-1 overflow-y-auto p-2 sm:p-3" aria-labelledby="book-title">
        <h2 id="book-title" className="text-[clamp(21px,4vw,32px)] font-extrabold">{TITLES[page]}</h2>
        <p className="font-semibold">{LESSONS[page]}</p>
        <p className="text-sm text-[var(--muted)]">{caption}</p>
        {page === 5 && <div className="hidden lg:flex items-center gap-3" aria-label="재즈 밴드 구성">
          {([["grand_piano","피아노"],["upright_bass","베이스"],["jazz_drum_kit","드럼"]] as const).map(([id,label])=>
            <figure key={id} className="flex flex-col items-center text-xs text-[var(--muted)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="" src={`./studio-assets/thumbs/${id}.png`} className="h-[64px] w-[92px] object-contain" loading="lazy"/>
              <figcaption>{label}</figcaption>
            </figure>)}
        </div>}
        {page === 5 && <div aria-label="네 박" className="flex gap-1">{[1, 2, 3, 4].map(beat => <span key={beat} className={"grid size-9 place-items-center rounded-lg border "+(frame?.beat === beat ? "bg-[var(--brass)] text-black" : "border-[var(--ink-3)]")}>{beat}</span>)}</div>}
        <p className="text-sm text-[var(--brass-2)]" aria-live={page === 5 ? "off" : "polite"}>{frame?.label || ""}</p>
        <p className="text-sm">{prompt}</p>
        <p className="text-sm font-bold text-[var(--ok)]" role="status">{feedback}</p>
      </div>
      <aside aria-label="롤북 조작" className="flex min-h-0 flex-[2] flex-col gap-1">
        <div className="flex min-h-0 flex-1 content-start flex-wrap items-center gap-1 overflow-y-auto">
          <button type="button" className="btn shrink-0 !px-3" onClick={isPlaying ? stop : startDemo}>{isPlaying ? "■ 정지" : "♪ 재생"}</button>
          {[1, 2, 3, 4, 6].includes(page) && <button type="button" className="btn shrink-0 !px-3" onClick={() => { stop(); setMode(1 - mode); }}>{mode ? "앞 장면" : "다른 장면"}</button>}
          {answers.map((answer, index) => <button type="button" className="btn shrink-0 !px-3 text-sm" key={answer} onClick={() => setFeedback(index === correct ? "맞았어요!" : "다시 생각해 보세요.")}>{answer}</button>)}
          {page === 7 && <button type="button" className="btn shrink-0 !px-3" onClick={() => changePage(7)}>다시 시작</button>}
        </div>
        {page === 5 && <button type="button" className="btn btn-primary shrink-0 !px-3" disabled={!isPlaying} onClick={() => setFeedback(frame?.beat === 1 ? "첫 박에 맞았어요!" : "첫 박을 기다려 다시 눌러 보세요.")}>첫 박!</button>}
        {page === 7 && exercise !== "done" && <button type="button" className="btn btn-primary shrink-0 !px-3" disabled={isPlaying} onClick={checkHand}>확인</button>}
      </aside>
    </div>
    {[2, 3, 6].includes(page) && mode === 1 && !isPlaying && <div className="h-11 shrink-0 px-[2px]" aria-label="이음 경로"><VoiceRibbon view={page === 6 ? voiceView(closeStart, close.hands[0], first.source, first.goal) : voiceView(first.from, first.to, first.source, first.goal)} /></div>}
    <div className="h-[clamp(116px,31%,235px)] shrink-0 rounded-xl bg-[#0b1515] p-[2px]" aria-label="예시 건반 삽화">
      <Keyboard looks={looks} marks={marks} labels="all"
        disabled={page !== 7 || exercise === "done" || isPlaying}
        fingers={page === 7 && !isPlaying ? edited : undefined}
        onFingersChange={page === 7 ? (next, note) => { setEdited(next); setFeedback(""); if (note !== undefined) { piano.unlock(); piano.play(note); } } : undefined}
        onNotice={page === 7 ? setFeedback : undefined} />
    </div>
  </section>;
}
