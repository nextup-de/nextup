/** The pause between two rounds of a background loop, in milliseconds: what the environment says when it is a number of at least `min`, else `fallback`. */
export function intervalOf(value: string | undefined, fallback: number, min = 500): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= min ? n : fallback;
}
