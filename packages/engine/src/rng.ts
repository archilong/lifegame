export function normalizeSeed(seed: number): number {
  return (seed >>> 0) === 0 ? 0x9e3779b9 : seed >>> 0;
}
export function nextUint32(rngState: number): { state: number; value: number } {
  const t = (rngState + 0x6d2b79f5) >>> 0;
  let r = t;
  r = Math.imul(r ^ (r >>> 15), r | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  const value = ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  return { state: t, value };
}
export function nextFloat(session: { rngState: number }): number {
  const { state, value } = nextUint32(session.rngState);
  session.rngState = state;
  return value;
}
export function nextInt(session: { rngState: number }, min: number, max: number): number {
  if (max <= min) return min;
  const f = nextFloat(session);
  return Math.floor(f * (max - min + 1)) + min;
}
export function pickWeighted<T>(
  session: { rngState: number },
  items: readonly T[],
  getWeight: (item: T) => number,
): T {
  if (items.length === 0) {
    throw new Error("pickWeighted: items must not be empty");
  }
  const weights = items.map((item) => Math.max(0, getWeight(item)));
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return items[0]!;
  let roll = nextFloat(session) * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i]!;
    if (roll < 0) return items[i]!;
  }
  return items[items.length - 1]!;
}
