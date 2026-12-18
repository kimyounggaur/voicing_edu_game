import { describe, it, expect } from "vitest";
import { placeFinger, moveFinger, removeFinger, placeNextWhite, fingersForHand, notesForFingers, FOURTH_FINGER } from "@/lib/fingers";

describe("three stable finger identities", () => {
  it("places immediately, rejects a fourth, retains identities through crossing", () => {
    let hand = placeFinger([], 62).fingers;
    hand = placeFinger(hand, 65).fingers;
    hand = placeFinger(hand, 72).fingers;
    expect(placeFinger(hand, 71)).toMatchObject({ fingers: hand, notice: FOURTH_FINGER });
    hand = moveFinger(hand, 1, 55).fingers;
    hand = moveFinger(hand, 3, 71).fingers;
    expect(notesForFingers(hand)).toEqual([55, 65, 71]);
    hand = moveFinger(hand, 1, 74).fingers;
    expect(hand).toEqual([{ id: 1, midi: 74 }, { id: 2, midi: 65 }, { id: 3, midi: 71 }]);
    expect(moveFinger(hand, 1, 65).fingers).toEqual(hand);
    expect(moveFinger(hand, 1, 77).fingers).toEqual(hand);
    expect(moveFinger(hand, 1, 74).playedMidi).toBeUndefined();
  });
  it("reuses a released ID and gives N the first empty white starting at C4", () => {
    let hand = fingersForHand([60, 62, 64]);
    hand = removeFinger(hand, 2).fingers;
    expect(placeNextWhite(hand)).toMatchObject({ selectedId: 2, playedMidi: 62 });
    expect(placeFinger(hand, 60).playedMidi).toBeUndefined();
  });
});
