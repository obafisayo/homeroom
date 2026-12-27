/** A fraction as written: 2/6 stays 2/6. Use sameValue to compare. */
export type Fraction = { n: number; d: number };

export const gcd = (x: number, y: number): number => (y === 0 ? Math.abs(x) : gcd(y, x % y));

export const lcm = (x: number, y: number): number => (x === 0 || y === 0 ? 0 : Math.abs(x * y) / gcd(x, y));

/** Exact comparison by cross multiplication. BigInt, so large rule results cannot round. */
export function sameValue(x: Fraction, y: Fraction): boolean {
  // Without this, 0/0 would equal every fraction.
  if (x.d === 0 || y.d === 0) return false;
  return BigInt(x.n) * BigInt(y.d) === BigInt(y.n) * BigInt(x.d);
}

export function lowestTerms({ n, d }: Fraction): Fraction {
  const shared = gcd(n, d) || 1;
  return { n: n / shared, d: d / shared };
}
