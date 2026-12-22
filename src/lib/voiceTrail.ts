import type { Hand } from "./music";
import type { RoundState } from "./round";

/**
 * 이음 길의 줄과 점. 줄 하나가 손가락 하나다.
 * 곧은 줄은 그대로 둔 손가락, 꺾인 줄은 옮긴 손가락이다. 맨 아래로 가는 줄은 늘 루트다.
 */
export type TrailTone = "root" | "hold" | "move" | "rest";
export interface TrailLine { step: number; from: number; to: number; tone: TrailTone }
export interface TrailDot { step: number; midi: number; tone: TrailTone }

/** 지나온 손. 다시 짚은 코드는 마지막으로 남긴 손을 적는다. 다음 이음이 거기서 시작하기 때문이다. */
export function trailHands({ catches, voicedHand }: Pick<RoundState, "catches" | "voicedHand">, count = 3): Hand[] {
  return catches.map((record, i) => catches[i + 1]?.fromHand ?? (i === catches.length - 1 ? voicedHand : null) ?? record.hand).slice(-count);
}

export function voiceTrail(hands: readonly Hand[]): { lines: TrailLine[]; dots: TrailDot[] } {
  const lines: TrailLine[] = [];
  const dots: TrailDot[] = [];
  hands.forEach((hand, step) => {
    const before = step > 0 ? hands[step - 1] : null;
    // 같은 건반에 남은 손가락부터 짝을 짓고, 나머지는 낮은 쪽부터 잇는다.
    const left = before?.filter((midi) => !hand.includes(midi)) ?? [];
    hand.forEach((to, voice) => {
      const held = Boolean(before?.includes(to));
      const tone: TrailTone = voice === 0 ? "root" : !before ? "rest" : held ? "hold" : "move";
      if (before) lines.push({ step: step - 1, from: held ? to : left.shift()!, to, tone });
      dots.push({ step, midi: to, tone });
    });
  });
  return { lines, dots };
}
