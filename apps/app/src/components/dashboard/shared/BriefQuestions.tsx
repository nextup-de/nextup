import type { BriefListStyles } from "./briefListStyles";

/** The questions of an idea's brief, numbered. Each screen brings its own classes (`c`). */
export function BriefQuestions({ title, questions, c }: { title: string; questions: readonly string[]; c: BriefListStyles }) {
  if (questions.length === 0) return null;
  return (
    <div className={c.section}>
      <span className={c.label}>{title}</span>
      <ol className={c.list}>
        {questions.map((q, i) => <li key={i} className={c.row}><span className={c.num}>{i + 1}</span><span className={`${c.main} ${c.text}`}>{q}</span></li>)}
      </ol>
    </div>
  );
}
