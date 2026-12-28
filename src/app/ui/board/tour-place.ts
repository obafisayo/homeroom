export type Box = { top: number; left: number; width: number; height: number };
type Size = { width: number; height: number };

const GAP = 18;
const EDGE = 12;

/** Where the guide's card goes: below what it points at, above it if there is no room, always on the screen. */
export function placeCard(target: Box | null, card: Size, screen: Size): { top: number; left: number } {
  const keepIn = (value: number, most: number) => Math.max(EDGE, Math.min(value, most - EDGE));
  if (!target)
    return {
      top: keepIn((screen.height - card.height) / 2, screen.height - card.height),
      left: keepIn((screen.width - card.width) / 2, screen.width - card.width),
    };
  const below = target.top + target.height + GAP;
  const fitsBelow = below + card.height + EDGE <= screen.height;
  return {
    top: keepIn(fitsBelow ? below : target.top - card.height - GAP, screen.height - card.height),
    left: keepIn(target.left + target.width / 2 - card.width / 2, screen.width - card.width),
  };
}
