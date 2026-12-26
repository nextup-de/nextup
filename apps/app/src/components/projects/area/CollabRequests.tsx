"use client";
// The requests people outside a team sent to your projects or your unit's, open ones first: who asked, from which
// project, by when, and to which project.
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { ShowAll, useCapped } from "@/components/ui/elements";
import type { IncomingRequest } from "@/features/projects/collab-view";
import { useT } from "@/i18n/client";
import { peopleOf } from "@/components/workspace/viewer";
import { ref } from "./projectRef";
import styles from "./Area.module.css";

const STATE_KEY = {
  new: "projectRequests.requestStateNew", stepped: "projectRequests.requestStateStepped", declined: "projectRequests.requestStateDeclined",
} as const;

export function CollabRequests({ rows }: { rows: IncomingRequest[] }) {
  const { href, f, seed } = useWorkspace();
  const t = useT();
  const people = peopleOf(seed.seats);
  const capped = useCapped(rows);
  return (
    <>
      <ul className={styles.rows}>
        {capped.shown.map((r) => {
          const asker = (r.request.byUserId !== null ? people.find((x) => x.userId === r.request.byUserId)?.name : null) ?? t("projectRequests.inboxSomeone");
          const from = r.fromProjects[0];
          return (
            <li key={r.project.id + r.request.id} className={styles.row} data-open={r.request.state === "new" ? "true" : undefined}>
              <div className={styles.rowMain}>
                <span className={styles.what}>{r.what ?? r.formTitle ?? t("projectRequests.inboxSomeone")}</span>
                <span className={styles.status} data-tone={r.request.state === "new" ? "open" : undefined}>{t(STATE_KEY[r.request.state])}</span>
              </div>
              <div className={styles.meta}>
                <span>{asker}{from ? " · " + t("progress.collabRequestFrom", { project: ref(from) }) : ""}</span>
                <span>{r.byDay !== null ? t("progress.collabRequestBy", { date: f(r.byDay) }) : t("progress.collabRequestAsked", { date: f(r.request.day) })}</span>
                <Link href={href("/projects/" + r.project.id)} className={styles.link}>{t("progress.collabRequestTo", { project: ref(r.project) })}</Link>
              </div>
            </li>
          );
        })}
      </ul>
      <ShowAll list={capped} showAll={(count) => t("common.showAll", { count })} showLess={t("common.showLess")} />
    </>
  );
}
