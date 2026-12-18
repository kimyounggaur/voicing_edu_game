"use client";
import { memo } from "react";
import { KEYBOARD_HIGH, KEYBOARD_LOW, isBlackKey, midiName } from "@/lib/music";
import type { LabelMode } from "@/store/progress";

export type KeyLook = "pressed" | "guide" | "reveal" | "wrong" | "right";

export interface KeyboardProps {
  /** 건반별 모양 */
  looks?: Record<number, KeyLook>;
  /** 건반 위에 적을 글자 (따로 주면 기본 표시 대신 씀) */
  marks?: Record<number, string>;
  labels: LabelMode;
  disabled?: boolean;
  onPress?: (midi: number) => void;
}

const WHITES: number[] = [];
for (let m = KEYBOARD_LOW; m <= KEYBOARD_HIGH; m++) if (!isBlackKey(m)) WHITES.push(m);
const BLACKS: { midi: number; at: number }[] = [];
for (let m = KEYBOARD_LOW; m <= KEYBOARD_HIGH; m++)
  if (isBlackKey(m)) BLACKS.push({ midi: m, at: WHITES.indexOf(m + 1) });

function defaultLabel(midi: number, mode: LabelMode): string | null {
  if (mode === "none") return null;
  const name = midiName(midi);
  if (mode === "c") return midi % 12 === 0 ? name : null;
  return name.replace(/\d+$/, "");
}

const WHITE_COLORS: Record<KeyLook, string> = {
  pressed: "bg-[var(--brass)] text-[#1b1405]",
  guide: "bg-[#fff6dd] text-[#1b1405] ring-4 ring-inset ring-[var(--brass)]",
  reveal: "bg-[var(--ok)] text-[#062a20]",
  right: "bg-[var(--ok)] text-[#062a20]",
  wrong: "bg-[var(--bad)] text-[#2a0905]",
};
const BLACK_COLORS: Record<KeyLook, string> = {
  pressed: "bg-[var(--brass)] text-[#1b1405]",
  guide: "bg-[#3a3320] text-[var(--brass-2)] ring-4 ring-inset ring-[var(--brass)]",
  reveal: "bg-[var(--ok)] text-[#062a20]",
  right: "bg-[var(--ok)] text-[#062a20]",
  wrong: "bg-[var(--bad)] text-[#2a0905]",
};
/** 색만으로 구분하지 않도록 모양 표시도 다르게 */
const SYMBOL: Partial<Record<KeyLook, string>> = { reveal: "●", right: "✓", wrong: "✕", guide: "○" };

function KeyboardImpl({ looks = {}, marks = {}, labels, disabled, onPress }: KeyboardProps) {
  const whiteW = 100 / WHITES.length;
  const press = (midi: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    if (!disabled) onPress?.(midi);
  };
  const label = (midi: number) => marks[midi] ?? defaultLabel(midi, labels);

  return (
    <div
      className="no-touch-ui relative h-full w-full select-none"
      role="group"
      aria-label="건반"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="absolute inset-0 flex gap-[2px]">
        {WHITES.map((m) => {
          const look = looks[m];
          return (
            <button
              key={m}
              type="button"
              aria-label={midiName(m)}
              aria-pressed={look === "pressed"}
              onPointerDown={press(m)}
              className={`relative flex flex-1 flex-col items-center justify-end rounded-b-[8px] pb-[6%] text-[13px] font-bold ${
                look ? WHITE_COLORS[look] : "bg-[var(--ivory)] text-[#5a5a6a]"
              }`}
            >
              {look && SYMBOL[look] && <span className="mb-1 text-base leading-none">{SYMBOL[look]}</span>}
              <span>{label(m)}</span>
            </button>
          );
        })}
      </div>
      {BLACKS.map(({ midi, at }) => {
        const look = looks[midi];
        // 닿는 영역은 흰 건반 폭의 90%, 보이는 검은 건반은 60% (가정)
        return (
          <button
            key={midi}
            type="button"
            aria-label={midiName(midi)}
            aria-pressed={look === "pressed"}
            onPointerDown={press(midi)}
            className="absolute top-0 flex h-[60%] justify-center"
            style={{ left: `${at * whiteW - whiteW * 0.45}%`, width: `${whiteW * 0.9}%` }}
          >
            <span
              className={`flex h-full w-[66%] flex-col items-center justify-end rounded-b-[6px] pb-[10%] text-[11px] font-bold shadow-[0_3px_0_rgba(0,0,0,0.35)] ${
                look ? BLACK_COLORS[look] : "bg-[var(--key-black)] text-[#9aa0bd]"
              }`}
            >
              {look && SYMBOL[look] && <span className="mb-1 text-sm leading-none">{SYMBOL[look]}</span>}
              <span>{label(midi)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const Keyboard = memo(KeyboardImpl);
