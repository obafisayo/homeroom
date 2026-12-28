import { describe, expect, test } from "vitest";
import { placeCard } from "@/app/ui/board/tour-place";

const card = { width: 400, height: 260 };
const screen = { width: 1440, height: 900 };

describe("where the guide's card goes", () => {
  test("in the middle when it points at nothing", () => {
    expect(placeCard(null, card, screen)).toEqual({ top: 320, left: 520 });
  });
  test("below its target, or above when there is no room", () => {
    expect(placeCard({ top: 100, left: 600, width: 200, height: 50 }, card, screen)).toEqual({
      top: 168,
      left: 500,
    });
    expect(placeCard({ top: 820, left: 600, width: 200, height: 60 }, card, screen).top).toBe(542);
  });
  test("always on the screen, on a phone and beside an edge", () => {
    const phone = { width: 390, height: 844 };
    const small = { width: 366, height: 300 };
    expect(placeCard({ top: 0, left: 0, width: 390, height: 844 }, small, phone)).toEqual({
      top: 12,
      left: 12,
    });
    expect(placeCard({ top: 5, left: 1300, width: 130, height: 44 }, card, screen).left).toBe(1028);
  });
});
