"use client";
// The head of the step panel: the key, the project, the link to Jira, the ⋯ menu and Close.
import { useDemo } from "@/components/dashboard/DemoProvider";
import { menuItems } from "@/features/projects/step-panel";
import type { ReducedProject, Step } from "@/features/projects/types";
import { safeUrl, type JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import type { StepPanelState } from "./useStepPanel";
import styles from "./Panel.module.css";

type Props = { p: ReducedProject; step: Step; jira: JiraRow; panel: StepPanelState; onClose: () => void };

/** This page's address with the step open. */
function linkTo(step: Step): string {
  const url = new URL(window.location.href);
  url.searchParams.set("step", step.id);
  return url.toString();
}

function ActionsMenu({ p, step, jira, panel }: Omit<Props, "onClose">) {
  const { showToast } = useDemo();
  const t = useT();
  const open = panel.openMenu === "actions";
  const pick = (item: ReturnType<typeof menuItems>[number]) => {
    panel.setOpenMenu(null);
    if (item === "remove") { panel.setRemoving(true); return; }
    void navigator.clipboard.writeText(linkTo(step))
      .then(() => showToast(t("projectSteps.linkCopied")))
      .catch(() => showToast(t("common.retry")));
  };
  return (
    <div className={styles.anchor} data-panel-menu="true">
      <button
        type="button" className={styles.icon} aria-label={t("projectSteps.stepMenu")} aria-expanded={open} aria-haspopup="menu"
        onClick={() => panel.setOpenMenu(open ? null : "actions")}
      >⋯</button>
      {open && <div className={styles.menu} role="menu" aria-label={t("projectSteps.stepMenu")}>
        {menuItems(p, step, jira, panel.rights).map((item) => (
          <button key={item} type="button" role="menuitem" onClick={() => pick(item)}>
            {t(item === "remove" ? "projectSteps.remove" : "projectSteps.copyLink")}
          </button>
        ))}
      </div>}
    </div>
  );
}

export function PanelHead({ onClose, ...rest }: Props) {
  const t = useT();
  const { p, step, jira } = rest;
  const jiraUrl = jira.state === "synced" && step.external?.system === "jira" ? safeUrl(step.external.url) : null;
  return (
    <header className={styles.head}>
      {step.external?.key && <span className={styles.key}>{step.external.key}</span>}
      <span className={styles.project}>{p.title}</span>
      {jiraUrl && <a className={styles.link} href={jiraUrl} target="_blank" rel="noreferrer noopener">{t("projectSteps.openInJira")} ↗</a>}
      <ActionsMenu {...rest} />
      <button type="button" className={styles.icon} onClick={onClose} aria-label={t("projectSteps.close")}>×</button>
    </header>
  );
}
