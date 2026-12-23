"use client";
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { raisedWith } from "@/features/cases/rows";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Projects.module.css";
import { ideaPath } from "@/features/ideas/page-path";

// Where to find the rest: the source cases and ideas with the files raised alongside, and a way back
// to the full list. The tickets and folders the work lives in are under Connected tools.
export function FilesPanel({ p }: { p: ReducedProject }) {
  const { S, href } = useWorkspace();
  const t = useT();
  const rows = p.sources.map((id) => {
    const c = S.cases.find((x) => x.id === id);
    if (c) return { id, title: c.title, to: href(ideaPath(id)), files: raisedWith(c).attachments };
    const i = S.ideas.find((x) => x.id === id);
    return { id, title: i?.title ?? id, to: i ? href("/ideas?id=" + id) : null, files: 0 };
  });

  return (
    <section className={styles.railSection} aria-labelledby={"files-" + p.id}>
      <h2 id={"files-" + p.id} className={styles.h3}>{t("projects.filesTitle")}</h2>
      <ul className={styles.links}>
        {rows.map((r) => (
          <li key={r.id} className={styles.linkRow}>
            {r.to ? <Link href={r.to} className={styles.link}>{r.title}</Link> : <span>{r.title}</span>}
            <span className={styles.muted}>{r.files > 0 ? t("projects.filesAttached", { count: r.files }) : t("projects.filesNone")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
