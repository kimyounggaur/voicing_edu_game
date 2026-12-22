"use client";
import { useRef, useState } from "react";
import { useStudioPrefs } from "@/store/studioPrefs";
import { T } from "@/lib/strings";
import { useProgress, type LabelMode } from "@/store/progress";

const LABEL_OPTIONS: { value: LabelMode; label: string }[] = [
  { value: "c", label: "C에만" },
  { value: "all", label: "모든 건반" },
  { value: "none", label: "표시 안 함" },
];

/** 설정 (설계서 3장) */
export function Settings({ onBack }: { onBack: () => void }) {
  const sound = useProgress((s) => s.settings.sound);
  const labels = useProgress((s) => s.settings.labels);
  const setSound = useProgress((s) => s.setSound);
  const setLabels = useProgress((s) => s.setLabels);
  const resetAll = useProgress((s) => s.resetAll);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  const motion = useStudioPrefs(s=>s.motion);
  const art = useStudioPrefs(s=>s.art);
  const lessonInput = useStudioPrefs(s=>s.lessonInput);
  const stage = useStudioPrefs(s=>s.stage);
  const configure = useStudioPrefs(s=>s.configure);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const cancel = () => { dialog.current?.close(); setConfirm(false); opener.current?.focus(); };
  const open = () => { setConfirm(true); dialog.current?.showModal(); requestAnimationFrame(()=>dialog.current?.querySelector<HTMLElement>('[data-cancel]')?.focus()); };

  return (
    <div className="safe flex h-full flex-col gap-3 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">{T.settings}</h1>
        <button type="button" className="btn" onClick={onBack}>
          ← {T.home}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">소리</div>
          <div className="flex gap-2">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                className={`btn flex-1 ${sound === v ? "btn-primary" : ""}`}
                aria-pressed={sound === v}
                onClick={() => setSound(v)}
              >
                {v ? "켜기" : "끄기"}
              </button>
            ))}
          </div>
          <p className="text-xs text-[var(--muted)]">{T.muteHint}</p>
        </section>
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">건반 음 이름 표시</div>
          <div className="flex gap-2">
            {LABEL_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`btn flex-1 !px-2 text-sm ${labels === o.value ? "btn-primary" : ""}`}
                aria-pressed={labels === o.value}
                onClick={() => setLabels(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </section>
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">움직임</div>
          <div className="flex gap-2">{(["system","reduced"] as const).map(v=><button key={v} type="button" className={`btn flex-1 ${motion===v?"btn-primary":""}`} aria-pressed={motion===v} onClick={()=>configure({motion:v})}>{v==="system"?"기기 따름":"줄이기"}</button>)}</div>
        </section>
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">그래픽</div>
          <div className="flex gap-2">{(["auto","still"] as const).map(v=><button key={v} type="button" className={`btn flex-1 ${art===v?"btn-primary":""}`} aria-pressed={art===v} onClick={()=>configure({art:v})}>{v==="auto"?"자동":"정지 이미지"}</button>)}</div>
          <p className="text-xs text-[var(--muted)]">정지 이미지는 모든 수업과 합주에서 사용할 수 있어요.</p>
        </section>
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">합주 무대</div>
          <div className="flex gap-2">{([["auto","자동"],["on","3D"],["off","평면"]] as const).map(([v,label])=><button key={v} type="button" className={`btn flex-1 ${stage===v?"btn-primary":""}`} aria-pressed={stage===v} onClick={()=>configure({stage:v})}>{label}</button>)}</div>
          <p className="text-xs text-[var(--muted)]">{art==="still"&&stage!=="off"?"그래픽이 ‘정지 이미지’라서 지금은 평면으로 나와요.":"3D가 버거운 기기에서는 스스로 평면으로 바뀌어요."}</p>
        </section>
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">수업 입력</div>
          <div className="flex gap-2">{(["direct","select"] as const).map(v=><button key={v} type="button" className={`btn flex-1 ${lessonInput===v?"btn-primary":""}`} aria-pressed={lessonInput===v} onClick={()=>configure({lessonInput:v})}>{v==="direct"?"기본":"선택 후 이동"}</button>)}</div>
        </section>
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">기록 지우기</div>
          {done ? <p role="status" className="text-sm">기록을 지웠어요. C조부터 다시 시작해요.</p> :
          <button type="button" ref={opener} className="btn" onClick={open} aria-expanded={confirm}>기록 지우기…</button>}
          <dialog ref={dialog} aria-label="기록 지우기 확인" className="panel fixed m-auto w-[min(440px,90vw)] p-5 text-[var(--ivory)] backdrop:bg-black/70" onCancel={e=>{e.preventDefault();cancel();}}>
            <h2 className="font-bold text-xl">기록을 지울까요?</h2>
            <p className="my-3 text-sm">열린 조, 배운 조, 점수, 복습 목록, 이어하기, 설정을 모두 지워요. 최초 방문 정보는 남고 되돌릴 수 없어요.</p>
            <div className="flex justify-between gap-5">
              <button data-cancel type="button" className="btn" onClick={cancel}>취소</button>
              <button type="button" className="btn bg-[var(--bad)] text-[#2a0905]" onClick={()=>{resetAll();useStudioPrefs.getState().reset();cancel();setDone(true);}}>기록 지우기</button>
            </div>
          </dialog>
        </section>
        <section className="panel flex flex-col gap-1 p-3 text-xs leading-relaxed text-[var(--muted)]">
          <div className="text-base font-bold text-[var(--ivory)]">앱 정보</div>
          <p>
            피아노 소리: Salamander Grand Piano V3, Alexander Holm, CC BY 3.0
            (creativecommons.org/licenses/by/3.0). 음 11개를 골라 3초로 자르고 MP3로 바꾼 뒤 RMS가 큰 채널을 선택하고 음량을 정규화했어요. 베이스와 드럼은 합성음이에요.
          </p>
          <p>
            개인정보: 열린 조, 배운 조, 최고 점수·콤보, 최근 20판, 이음 복습, 미완료 수업 한 건과 설정을 이 브라우저에만 저장하고 외부로 보내지 않아요. 로그인은 없어요. 위 기록 지우기 버튼으로 삭제할 수 있어요. 브라우저 삭제·저장 거부 등으로 기록이 사라질 수 있어요. iOS 홈 화면 앱과 Safari의 기록은 다를 수 있어요.
          </p>
          <p>{T.appName} · 스튜디오 UI·UX</p>
        </section>
      </div>
    </div>
  );
}
