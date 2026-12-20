// The company admin's front page (features/admin/nav.ts, adminScope "company"): who can get in,
// whether the assistant is on, and what needs doing. Nothing about servers, other companies or our
// own tooling - that is admin.sellux.ch. Props in, JSX out.
import type { CompanyRow } from "@/features/admin/rows";
import type { ConsoleOverviewFacts } from "@/server/console-guard";
import { consoleTodo } from "@/features/admin/console-overview";
import { formatDate } from "@/i18n/format";
import type { T } from "@/i18n";
import styles from "@/app/admin/admin.module.css";
import { getT } from "@/i18n/server";

/** A company stack whose database does not hold its COMPANY_SLUG yet - the seed has not run. */
export async function CompanyMissing() {
  const t = await getT();
  return (
    <section className={styles.card}>
      <h1>{t("adminConsole.missingTitle")}</h1>
      <p className="nh-hint">{t("adminConsole.missingText")}</p>
    </section>
  );
}

/** The console's own front page (ITC-G1, ITC-H1): who can get in, what is connected, what to do. */
export function ConsoleOverview({ company, facts, base, t }: { company: CompanyRow; facts: ConsoleOverviewFacts; base: string; t: T }) {
  const state = (on: boolean) => (on ? t("adminConsole.on") : t("adminConsole.off"));
  const c = facts.connectors;
  const names = [
    c.jira ? t("adminConsole.connectorJira") : null,
    c.m365 ? t("adminConsole.connectorM365") : null,
    c.ai ? t("adminConsole.connectorAi") : null,
  ].filter((x): x is string => x !== null);
  // Both 24 h in en and de, so the locale does not matter for a time of day.
  const support = facts.support
    ? t("adminConsole.supportOpen", { time: formatDate("en", facts.support.until, "time") })
    : t("adminConsole.supportNone");
  const todo = consoleTodo(facts, facts.via ?? "stack-admin");
  return (
    <>
      <section className={styles.card} data-testid="console-overview-card">
        <div className={styles.cardHead}>
          <h1>{company.name}</h1>
        </div>
        <p className={`nh-hint ${styles.lead}`}>{t("adminConsole.overviewLead")}</p>
        <div className={styles.counts}>
          <a className={styles.count} href={`${base}/people`} data-testid="console-overview-admins" data-tone={facts.admins === 0 ? "warn" : undefined}>
            <span className={styles.countText}>{t(facts.admins === 1 ? "adminConsole.adminsOne" : "adminConsole.admins", { count: facts.admins })}</span>
          </a>
          <a className={styles.count} href={`${base}/people#microsoft`} data-testid="console-overview-entra">
            <span className={styles.countText}>{t("adminConsole.entraState", { state: state(facts.entra) })}</span>
          </a>
          <a className={styles.count} href={`${base}/connectors`} data-testid="console-overview-connectors">
            <span className={styles.countText}>
              {t("adminConsole.connectorsState", { list: names.length ? names.join(", ") : t("adminConsole.noConnectors") })}
            </span>
          </a>
          <a className={styles.count} href={`${base}/assistant`} data-testid="console-overview-assistant">
            <span className={styles.countText}>{t("adminConsole.assistantState", { state: state(facts.assistant) })}</span>
          </a>
          <a className={styles.count} href={`${base}/support`} data-testid="console-overview-support" data-tone={facts.support ? "warn" : undefined}>
            <span className={styles.countText}>{support}</span>
          </a>
        </div>
      </section>

      <section className={styles.card} data-testid="console-overview-todo">
        <h2>{t("adminConsole.todoTitle")}</h2>
        {todo.length ? (
          <div className={styles.rows}>
            {todo.map((line) => (
              <div key={line.key} className={styles.row}>
                <span>{t(line.key)}</span>
                <a className="nh-btn nh-btn-ghost nh-btn-sm" href={`${base}${line.href}`}>{t("adminConsole.todoOpen")}</a>
              </div>
            ))}
          </div>
        ) : (
          <p className="nh-hint">{t("adminConsole.todoNone")}</p>
        )}
      </section>
    </>
  );
}
