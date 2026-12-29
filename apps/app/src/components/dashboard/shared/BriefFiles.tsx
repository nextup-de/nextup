import { tagTone } from "@/features/ideas/brief";
import type { BriefStyles } from "./briefStyles";

/** The files that came with an idea: type, name, size. */
export function BriefFiles({ files, c }: { files: readonly { name: string; ext: string; shown: string; meta: string }[]; c: BriefStyles }) {
  return (
    <ul className={c.list}>
      {files.map((f, i) => (
        <li key={f.name + i} className={c.row} title={f.name}>
          <span className={c.fileType} data-ext={f.ext} data-tone={tagTone(f.ext)}>{f.ext}</span>
          <span className={c.fileMain}><span className={c.title}>{f.shown}</span></span>
          <span className={c.end}>{f.meta}</span>
        </li>
      ))}
    </ul>
  );
}
