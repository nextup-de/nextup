// Two versions of an idea's text, word by word (Paper "Progress · idea · Compare versions"): what went out struck through on the
// left, what came in bold on the right. A longest common run of words, so a moved sentence reads as gone and new. Pure.
export type DiffPart = { text: string; kind: "same" | "gone" | "new" };

const words = (s: string): string[] => s.split(/(\s+)/).filter((w) => w !== "");

/** The parts of `before` (same and gone) and of `after` (same and new), each in its own order, spaces kept. */
export function diffWords(before: string, after: string): { before: DiffPart[]; after: DiffPart[] } {
  const a = words(before), b = words(after);
  // Long texts: a table of a.length × b.length stays small for an idea (a few hundred words); past that, the whole text is gone and new.
  if (a.length * b.length > 400_000) return { before: [{ text: before, kind: "gone" }], after: [{ text: after, kind: "new" }] };
  const L: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const left: DiffPart[] = [], right: DiffPart[] = [];
  // Runs of one kind are one part.
  const push = (out: DiffPart[], text: string, kind: DiffPart["kind"]) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ text, kind });
  };
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { push(left, a[i], "same"); push(right, b[j], "same"); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) push(left, a[i++], "gone");
    else push(right, b[j++], "new");
  }
  while (i < a.length) push(left, a[i++], "gone");
  while (j < b.length) push(right, b[j++], "new");
  return { before: left, after: right };
}
