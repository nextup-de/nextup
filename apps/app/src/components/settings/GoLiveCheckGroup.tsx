"use client";
// One group of the go-live checklist (needed or recommended), each check with its result and a link to its
// section. This page is about the move to pilot: a check the pilot needs sits with the needed ones (Q9.7).
import Link from "next/link";
import { checkName, checkValues } from "@/features/pilot/go-live-view";
import { levelAt, type GoLiveCheck } from "@/features/pilot/go-live";
import { useFormat, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { MARK } from "./goLiveLabels";
import styles from "./GoLive.module.css";

type Props = {
  checks: GoLiveCheck[] | null; level: "needed" | "recommended"; count: { done: number; total: number };
  links: Record<string, { href: string; label: string }>;
};
const LABEL: Record<Props["level"], MessageKey> = { needed: "settingsGoLive.needed", recommended: "settingsGoLive.recommended" };

export function GoLiveCheckGroup({ checks, level, count, links }: Props) {
  const t = useT();
  const f = useFormat();
  const checkLine = (c: GoLiveCheck) => t(c.line, checkValues(c, t, f.date));
  const list = (checks ?? []).filter((c) => levelAt(c, "pilot") === level);
  if (list.length === 0) return null;
  return (
    <div className={styles.group}>
      <div className={styles.groupHead}>
        <span>{t(LABEL[level])}</span>
        <span className={styles.groupCount}>{t("settingsGoLive.doneOf", { n: count.done, m: count.total })}</span>
      </div>
      <ul className={styles.rows}>
        {list.map((c) => {
          // The agreements are recorded further down this page.
          const link = c.key === "agreements" ? { href: "#agreements", label: t("settingsGoLive.agreementsTitle") } : c.console ? { href: c.console, label: t("settingsGoLive.linkConsoleAssistant") } : c.section ? links[c.section] : undefined;
          return (
            <li key={c.key} className={styles.check} data-state={c.state} data-testid={`settings-golive-check-${c.key}`}>
              <span className={styles.mark} aria-hidden="true">{MARK[c.state]}</span>
              <span className={styles.name}>{t(checkName(c))}</span>
              <span className={styles.result}>{checkLine(c)}</span>
              {link ? <Link className={styles.link} href={link.href}>{t("settingsGoLive.sectionLink", { section: link.label })}</Link> : <span />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
