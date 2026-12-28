import { expect, test } from "vitest";
import { pathOf, type Stroke, touches } from "@/app/ui/board/marks";

const line: Stroke = {
  id: "x",
  pen: "black",
  points: [
    [0, 0],
    [100, 0],
  ],
};

test("the eraser removes a line it crosses between two points, and leaves one it misses", () => {
  expect(touches(line, [50, 5], 14)).toBe(true);
  expect(touches(line, [50, 40], 14)).toBe(false);
  expect(touches(line, [130, 0], 14)).toBe(false);
});

test("a tap draws a dot, and a line ends where the pen was lifted", () => {
  expect(pathOf([[3, 4]])).toBe("M3 4h0.1");
  expect(touches({ ...line, points: [[3, 4]] }, [5, 5], 14)).toBe(true);
  expect(
    pathOf([
      [0, 0],
      [10, 0],
      [20, 10],
    ]),
  ).toMatch(/20 10 20 10$/);
});
