import s from "./DashboardBoard.module.css";

/** "2 working days" or "0 of 55": the number large, the words after it small. "59%" stays whole. */
export function BigValue({ text }: { text: string }) {
  const m = /^(\S+)\s+(.+)$/.exec(text);
  return (
    <span className={s.tileValue}>
      {m ? <>{m[1]}<span className={s.tileUnit}> {m[2]}</span></> : text}
    </span>
  );
}
