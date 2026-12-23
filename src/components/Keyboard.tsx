"use client";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { KEYBOARD_HIGH, KEYBOARD_LOW, isBlackKey, type Chord } from "@/lib/music";
import { keyNameFor } from "@/lib/keyNames";
import { fingerAt, moveFinger, placeFinger, removeFinger, placeNextWhite, type Finger, type FingerId, type FingerResult } from "@/lib/fingers";
import { FINGER_TEXT } from "@/lib/strings";
import { WHITE_KEYS } from "@/lib/voiceView";
import type { LabelMode } from "@/store/progress";

export type KeyLook = "pressed" | "guide" | "reveal" | "wrong" | "right" | "departed" | "shared" | "moved";
export interface KeyboardProps {
  looks?: Record<number, KeyLook>;
  marks?: Record<number, string>;
  labels: LabelMode;
  disabled?: boolean;
  fingers?: readonly Finger[];
  onFingersChange?: (next: Finger[], playedMidi?: number) => void;
  onNotice?: (message: string) => void;
  movementMode?: "direct" | "select";
  onInteractionEnd?: () => void;
  onSelectionChange?: (id?: FingerId) => void;
  /** 음 이름의 철자를 정하는 코드: 지금 잡을 코드와 아직 쥐고 있는 앞 코드. 둘 다 없으면 검은건반은 샵으로 적는다. */
  chord?: Chord | null;
  fromChord?: Chord | null;
}
const WHITES = WHITE_KEYS;
const BLACKS = Array.from({ length: KEYBOARD_HIGH - KEYBOARD_LOW + 1 }, (_, i) => i + KEYBOARD_LOW).filter(isBlackKey)
  .map((midi) => ({ midi, at: WHITES.indexOf(midi + 1) }));
type NameOf = (midi: number, withOctave?: boolean) => string;
function defaultLabel(midi: number, mode: LabelMode, nameOf: NameOf): string | null {
  if (mode === "none") return null;
  return mode === "c" ? (midi % 12 === 0 ? nameOf(midi) : null) : nameOf(midi, false);
}
const color: Record<KeyLook, string> = {
  pressed: "bg-[var(--brass)] text-[#1b1405]",
  guide: "bg-[var(--ink-3)] text-white ring-2 ring-inset ring-[var(--brass)]",
  reveal: "bg-[var(--ok)] text-[#062a20]",
  right: "bg-[var(--ok)] text-[#062a20]",
  wrong: "bg-[var(--bad)] text-[#2a0905]",
  departed: "ring-2 ring-inset ring-[var(--brass)] outline-dashed -outline-offset-4 outline-[#756128]",
  shared: "bg-[var(--ok)] text-[#062a20] ring-2 ring-inset ring-white",
  moved: "bg-[var(--voice-move)] text-[#2a1505]",
};
const SYMBOL: Partial<Record<KeyLook, string>> = { reveal: "●", right: "✓", wrong: "✕", guide: "○", departed: "·", shared: "＝", moved: "✓" };
type Pointer = { id: FingerId; origin: number; existing: boolean; moved: boolean };
const EMPTY: readonly Finger[] = [];

function KeyboardImpl({ looks = {}, marks = {}, labels, disabled, fingers = EMPTY, onFingersChange, onNotice, movementMode = "direct", onInteractionEnd, onSelectionChange, chord, fromChord }: KeyboardProps) {
  const nameOf: NameOf = (midi, withOctave = true) => keyNameFor(midi, chord, fromChord, withOctave);
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<readonly Finger[]>(fingers);
  const selected = useRef<FingerId | undefined>(undefined);
  const [selectedId, setSelectedId] = useState<FingerId>();
  const [keyboardUsed, setKeyboardUsed] = useState(false);
  const pointers = useRef(new Map<number, Pointer>());
  const props = useRef({ disabled, onFingersChange, onNotice, movementMode, onInteractionEnd, onSelectionChange });
  useLayoutEffect(() => {
    props.current = { disabled, onFingersChange, onNotice, movementMode, onInteractionEnd, onSelectionChange };
    live.current = fingers;
  });
  const select = useCallback((id?: FingerId) => {
    selected.current = id;
    setSelectedId(id);
    props.current.onSelectionChange?.(id);
  }, []);
  const cleanup = useCallback(() => {
    const el = root.current;
    const ids = [...pointers.current.keys()];
    pointers.current.clear();
    if (ids.length) props.current.onInteractionEnd?.();
    for (const id of ids) {
      try { if (el?.hasPointerCapture(id)) el.releasePointerCapture(id); } catch { /* pointer ended */ }
    }
  }, []);
  useEffect(() => {
    if (disabled) cleanup();
  }, [disabled, cleanup]);
  const priorMode = useRef(movementMode);
  useLayoutEffect(() => {
    if (priorMode.current !== movementMode) { priorMode.current = movementMode; cleanup(); select(); }
  }, [movementMode, cleanup, select]);
  useEffect(() => {
    window.addEventListener("orientationchange", cleanup);
    window.addEventListener("resize", cleanup);
    window.addEventListener("blur", cleanup);
    document.addEventListener("visibilitychange", cleanup);
    return () => {
      cleanup();
      window.removeEventListener("orientationchange", cleanup);
      window.removeEventListener("resize", cleanup);
      window.removeEventListener("blur", cleanup);
      document.removeEventListener("visibilitychange", cleanup);
    };
  }, [cleanup]);
  const publish = useCallback((result: FingerResult) => {
    if (result.notice) {
      props.current.onNotice?.(result.notice);
      return;
    }
    if (result.selectedId !== undefined) select(result.selectedId);
    else if (selected.current && !result.fingers.some(f=>f.id===selected.current)) select();
    const prior = live.current;
    if (result.fingers.length === prior.length && result.fingers.every((f, i) => f.id === prior[i].id && f.midi === prior[i].midi)) return;
    live.current = result.fingers;
    props.current.onFingersChange?.(result.fingers, result.playedMidi);
  }, [select]);
  const keyAtPoint = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-midi]");
    return el && root.current?.contains(el) ? Number(el.dataset.midi) : undefined;
  };
  const blocked = () => {
    if (!props.current.disabled) return false;
    props.current.onNotice?.(FINGER_TEXT.locked);
    return true;
  };
  const tapSelect = (midi: number) => {
    const existing = fingerAt(live.current, midi);
    const chosen = live.current.find(f=>f.id===selected.current);
    if (existing) select(existing.id===chosen?.id ? undefined : existing.id);
    else if (chosen) { publish(moveFinger(live.current,chosen.id,midi)); select(); }
    else { publish(placeFinger(live.current,midi)); select(); }
    props.current.onInteractionEnd?.();
  };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || pointers.current.has(e.pointerId)) return;
    const midi = keyAtPoint(e.clientX, e.clientY);
    if (midi === undefined) return;
    e.preventDefault();
    if (blocked()) return;
    if (!props.current.onFingersChange) return;
    if (props.current.movementMode === "select") { tapSelect(midi); return; }
    let finger = fingerAt(live.current, midi);
    const existing = !!finger;
    if (finger && [...pointers.current.values()].some((p) => p.id === finger!.id)) return;
    if (!finger) {
      const result = placeFinger(live.current, midi);
      publish(result);
      finger = fingerAt(live.current, midi);
    }
    if (!finger) return;
    select(finger.id);
    pointers.current.set(e.pointerId, { id: finger.id, origin: midi, existing, moved: false });
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* no capture on virtual input */ }
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointer = pointers.current.get(e.pointerId);
    if (!pointer || props.current.disabled) return;
    const midi = keyAtPoint(e.clientX, e.clientY);
    if (midi === undefined) { pointer.moved = true; return; }
    if (live.current.some((f) => f.midi === midi && f.id !== pointer.id)) {
      pointer.moved ||= midi !== pointer.origin;
      return;
    }
    const result = moveFinger(live.current, pointer.id, midi);
    if (midi !== pointer.origin) pointer.moved = true;
    publish(result);
  };
  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = pointers.current.get(e.pointerId);
    pointers.current.delete(e.pointerId);
    if (!p) return;
    if (!props.current.disabled) {
      const midi = keyAtPoint(e.clientX, e.clientY);
      if (midi !== undefined) {
        const f = live.current.find(({ id }) => id === p.id);
        if (f && midi !== f.midi) {
          p.moved = true;
          if (!fingerAt(live.current, midi)) publish(moveFinger(live.current, p.id, midi));
        } else if (p.existing && !p.moved && midi === p.origin && f?.midi === p.origin) {
          publish(removeFinger(live.current, p.id));
        }
      }
    }
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    props.current.onInteractionEnd?.();
  };
  const activate = (midi: number) => {
    if (blocked()) return;
    if (!props.current.onFingersChange) return;
    if (props.current.movementMode === "select") { tapSelect(midi); return; }
    const f = fingerAt(live.current, midi);
    if (f && [...pointers.current.values()].some((p) => p.id === f.id)) return;
    publish(f ? removeFinger(live.current, f.id) : placeFinger(live.current, midi));
    props.current.onInteractionEnd?.();
  };

  // Shortcuts are scoped to the mounted keyboard. Browser/IME and text editing combinations remain native.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (root.current?.closest("[inert]") || !props.current.onFingersChange || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.isComposing) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input,textarea,select,[contenteditable=true],button,a[href],[role=button]") && !root.current?.contains(target)) return;
      if (target?.closest("input,textarea,select,[contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      if (!["n", "1", "2", "3", "arrowleft", "arrowright", "arrowup", "arrowdown", "backspace", "delete"].includes(k)) return;
      if (target?.closest("dialog[open]") && !root.current?.closest("dialog[open]")) return;
      if (props.current.disabled) { props.current.onNotice?.(FINGER_TEXT.locked); return; }
      e.preventDefault();
      setKeyboardUsed(true);
      if (["1", "2", "3"].includes(k)) {
        const id = Number(k) as FingerId;
        if (live.current.some((f) => f.id === id)) select(id);
      } else if (k === "n") publish(placeNextWhite(live.current));
      else {
        const f = live.current.find(({ id }) => id === selected.current) || live.current[0];
        if (!f || [...pointers.current.values()].some(({ id }) => id === f.id)) return;
        if (k === "delete" || k === "backspace") publish(removeFinger(live.current, f.id));
        else publish(moveFinger(live.current, f.id, f.midi + ({ arrowup: 12, arrowdown: -12, arrowleft: -1, arrowright: 1 }[k] ?? 0)));
      }
      props.current.onInteractionEnd?.();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [publish, select]);

  const whiteW = 100 / WHITES.length;
  const renderKey = (m: number, black = false, at = 0) => {
    const finger = fingerAt(fingers, m);
    const look = looks[m] || (finger ? "pressed" : undefined);
    const label = marks[m] ?? defaultLabel(m, labels, nameOf);
    const ink = look && look !== "departed" ? color[look] : (black ? "bg-[var(--key-black)] text-[#cdd1e3]" : "bg-[var(--ivory)] text-[#4c4c60]");
    const role = look && SYMBOL[look];
    const selectedKey = !!finger && selectedId === finger.id && (keyboardUsed || movementMode === "select");
    const keyBody = (
      <>
        {finger && <span className={`pointer-events-none absolute left-1/2 z-10 grid -translate-x-1/2 place-items-center rounded-full border-2 border-[#614320] bg-[#f3bd75] px-0.5 text-[clamp(8px,1.3vw,13px)] leading-[1.5] font-bold text-[#162025] shadow-sm ${selectedKey ? "outline-2 outline-white" : ""}`}
          style={{ top: black ? "36%" : "61%" }} aria-hidden="true">{nameOf(m)}</span>}
        {role && <span className="pointer-events-none mb-1 text-sm leading-none" aria-hidden="true">{role}</span>}
        <span className="pointer-events-none min-h-[12px]">{marks[m] ? (/^[137]$/.test(marks[m]) ? marks[m] + "음" : marks[m]) : label}</span>
      </>
    );
    return <button key={m} type="button" data-midi={m} aria-label={`${nameOf(m)}${finger ? ", 눌림" : ""}${marks[m] ? `, ${marks[m].replace(/^([137])$/,"$1음")}` : ""}${look==="shared"?", 유지":look==="wrong"?", 수정":""}`} aria-pressed={!!finger}
        aria-disabled={disabled || undefined} onClick={(e) => { if (e.detail === 0) activate(m); }}
        className={black
          ? "absolute top-0 z-[2] flex h-[60%] justify-center rounded-b-md"
          : `relative flex flex-1 flex-col items-center justify-end rounded-b-md border-r-2 border-[#15262a] pb-2 text-[clamp(8px,1.3vw,12px)] font-bold shadow-[inset_0_-4px_0_rgba(0,0,0,.17),inset_1px_0_0_rgba(255,255,255,.5)] ${ink} ${look === "departed" ? color.departed : ""}`}
        style={black ? { left: `${at * whiteW - whiteW * 0.45}%`, width: `${whiteW * 0.9}%` } : undefined}>
      {black ? <span className={`pointer-events-none relative flex h-full w-[66%] flex-col items-center justify-end rounded-b-md pb-1 text-[clamp(8px,1.3vw,12px)] font-bold shadow-[0_5px_0_rgba(0,0,0,.55),inset_0_1px_2px_rgba(255,255,255,.2),inset_0_-4px_0_rgba(0,0,0,.4)] ${ink} ${look === "departed" ? color.departed : ""}`}>{keyBody}</span> : keyBody}
    </button>;
  };

  return <div ref={root} className="no-touch-ui relative h-full w-full select-none" role="group" aria-label={FINGER_TEXT.keyboard}
      onContextMenu={(e) => e.preventDefault()} onPointerDown={down} onPointerMove={move} onPointerUp={end}
      onPointerCancel={(e) => {if(pointers.current.delete(e.pointerId)) props.current.onInteractionEnd?.();}} onLostPointerCapture={(e) => {if(pointers.current.delete(e.pointerId)) props.current.onInteractionEnd?.();}}>
    <div className="absolute inset-0 flex">{WHITES.map((m) => renderKey(m))}</div>
    {BLACKS.map(({ midi, at }) => renderKey(midi, true, at))}
    {keyboardUsed && selectedId !== undefined && fingers.some(f=>f.id===selectedId) && <span role="status" className="pointer-events-none absolute top-0 right-1 z-[3] rounded-b bg-[#182c32] px-2 text-[12px] font-bold text-[#fff4df]">선택 {selectedId} · {nameOf(fingers.find(f=>f.id===selectedId)!.midi)}</span>}
  </div>;
}

export const Keyboard = memo(KeyboardImpl);
