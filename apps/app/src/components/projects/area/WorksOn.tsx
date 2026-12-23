"use client";
// The projects you work on but do not lead: the lead and your own next step.
import Link from "next/link";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { ShowAll, useCapped } from "@/components/ui/elements";
import { nextSteps } from "@/features/projects/tabs";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { ref } from "./projectRef";
import styles from "./Area.module.css";

export function WorksOn({ list }: { list: ReducedProject[] }) {
  const { href } = useWorkspace();
  const { actorUserId } = useViewer();
  const t = useT();
  const capped = useCapped(list);
  return (
    <>
      <ul className={styles.rows}>
        {capped.shown.map((p) => {
          const step = nextSteps(p.steps.filter((s) => !s.dropped && actorUserId !== null && s.ownerUserId === actorUserId), 1)[0];
          return (
            <li key={p.id} className={styles.row}>
              <div className={styles.rowMain}>
                <Link href={href("/projects/" + p.id)} className={styles.link}>{ref(p)}</Link>
                <span className={styles.status}>{t(("projects.status_" + p.status) as "projects.status_planning")}</span>
              </div>
              <div className={styles.meta}>
                <span>{t("projects.cardLead", { name: p.lead })}</span>
                {step && <span>{t("progress.collabYourStep", { text: step.text })}</span>}
              </div>
            </li>
          );
        })}
      </ul>
      <ShowAll list={capped} showAll={(count) => t("common.showAll", { count })} showLess={t("common.showLess")} />
    </>
  );
}
