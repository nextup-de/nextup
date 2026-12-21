import { type IdeaBrief, tagTone } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";

// Attachments as one grouped list: type, name, size.
export function FileRows({ files }: { files: IdeaBrief["files"] }) {
  return (
    <ul className={styles.group}>
      {files.map((f) => (
        <li key={f.name} className={styles.gRow} title={f.name}>
          <span className={styles.srcTag} data-tone={tagTone(f.ext)}>{f.ext}</span>
          <span className={`${styles.gMain} ${styles.gLine}`}><span className={styles.gTitle}>{f.short}</span></span>
          <span className={styles.gEnd}>{f.size}</span>
        </li>
      ))}
    </ul>
  );
}
