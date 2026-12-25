"use client";
// The first step as the viewer's one move on the Overview (NextMove).
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/components/workspace/contexts";
import { ADDABLE_PAGES, pagesOf } from "@/features/projects/pages";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { usePageActs } from "../../page/usePageActs";
import styles from "./Overview.module.css";

/** A running project without steps: add the first one, on the page that holds the board (or add that page). */
export function FirstStepMove({ p }: { p: ReducedProject }) {
  const { href, flag } = useWorkspace();
  const t = useT();
  const router = useRouter();
  const pageActs = usePageActs(p);
  const [adding, setAdding] = useState(false);
  const steps = pagesOf(p, { agent: flag("agent") }).find((x) => x.tools.some((tool) => tool.kind === "board" || tool.kind === "list")) ?? null;
  const ready = ADDABLE_PAGES.find((x) => x.id === "steps") ?? null;
  const addStepsPage = async () => {
    if (!ready) return;
    setAdding(true);
    const result = await pageActs.create({ pageId: ready.id, title: ready.title, icon: ready.icon, tools: ready.tools.map(({ kind }) => ({ kind })) });
    setAdding(false);
    if (result.ok) router.push(href(`/projects/${p.id}?page=${ready.id}`));
  };
  return (
    <div className={styles.moveRow}>
      <h3 className={styles.cardTitle}>{t("projectHub.overviewStartTitle")}</h3>
      {steps
        ? <Link className="nh-btn nh-btn-primary nh-btn-sm" href={href(`/projects/${p.id}?page=${steps.id}`)}>{t("projectHub.overviewAddFirstStep")}</Link>
        : ready && <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" disabled={adding} onClick={() => void addStepsPage()}>{t("projectHub.overviewAddStepsPage")}</button>}
    </div>
  );
}
