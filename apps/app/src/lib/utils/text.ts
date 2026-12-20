// Shortening text to a length. Pure. Each name says where it cuts and what it adds; they differ on purpose, so a
// caller picks the one whose result it needs rather than the shortest name.

/** The first `max` UTF-16 units, nothing added. */
export const cut = (s: string, max: number): string => (s.length <= max ? s : s.slice(0, max));

/** The first `max` characters, counted by code point so an emoji is never split; nothing added. */
export const cutChars = (s: string, max: number): string => Array.from(s).slice(0, max).join("");

/** At most `max` characters, nothing added: up to the last sentence end when that is past half of `max`, trimmed. */
export function cutAtSentence(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const stop = Math.max(head.lastIndexOf(". "), head.lastIndexOf(".\n"));
  return (stop > max / 2 ? head.slice(0, stop + 1) : head).trim();
}

/** At most `max` characters, the last one "…" when it was cut. */
export const ellipsize = (s: string, max: number): string => (s.length > max ? s.slice(0, max - 1) + "…" : s);

/** As `ellipsize`, without the spaces that would stand before the "…". */
export const ellipsizeTrimmed = (s: string, max: number): string => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);

/** As `ellipsize`, counted by code point so an emoji is never split. */
export const ellipsizeChars = (s: string, max: number): string => {
  const chars = Array.from(s);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : s;
};

/** At most `max` characters with the "…": a cut drops the word that did not fit whole. */
export const ellipsizeAtWord = (s: string, max: number): string => (s.length <= max ? s : s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…");

/** Over `max` characters: the whole words of the first `max`, then "…" (so up to `max` + 1 in all). */
export const wordsUpTo = (s: string, max: number): string => (s.length > max ? s.slice(0, max).replace(/\s+\S*$/, "") + "…" : s);
