type Window = { start: number; count: number };

/** Counts actions per key in fixed windows. Kept in memory, because one server runs the whole app. */
export class RateLimit {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly max: number,
    private readonly perMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  private current(key: string): Window {
    const known = this.windows.get(key);
    if (known && this.now() - known.start < this.perMs) return known;
    if (this.windows.size > 10_000) this.windows.clear(); // Never let the counter itself fill the memory.
    const fresh = { start: this.now(), count: 0 };
    this.windows.set(key, fresh);
    return fresh;
  }

  /** Uses one turn. False means wait. */
  take(key: string): boolean {
    return ++this.current(key).count <= this.max;
  }

  isFull(key: string): boolean {
    return this.current(key).count >= this.max;
  }
}

const MINUTE = 60_000;
export const LIMITS = {
  newVisitors: new RateLimit(40, 10 * MINUTE),
  attacks: new RateLimit(12, MINUTE),
  jobs: new RateLimit(12, MINUTE),
  control: new RateLimit(30, MINUTE),
  asks: new RateLimit(15, MINUTE),
  /** Each new class asks real AI several times, and the author pays for it. */
  newClasses: new RateLimit(5, 10 * MINUTE),
  newClassesForAll: new RateLimit(40, 60 * MINUTE),
  liveAsksForAll: new RateLimit(60, 60 * MINUTE),
  hub: new RateLimit(120, MINUTE),
  /** Refused messages are logged, so they get their own small limit. Junk cannot fill the log. */
  hubRefusals: new RateLimit(20, 10 * MINUTE),
};

/** One more piece of live work. Gives back the reason when there have been too many. */
export function takeNewClass(visitorId: string): string | null {
  if (!LIMITS.newClasses.take(visitorId))
    return "You can ask for 5 new pieces of live work every 10 minutes. Wait a little and try again.";
  if (!LIMITS.newClassesForAll.take("everyone"))
    return "Many people are using live AI. Try again later, or pin classes 1 to 5.";
  return null;
}
