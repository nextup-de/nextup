"use client";
import { useState } from "react";
import { useAct, useLook, useShell } from "@/components/workspace/contexts";
import { standingOn, versionsOf } from "@/components/workspace/derive";
import { useT } from "@/i18n/client";
import { caseActions, questionOpen, reviseThenAnswer } from "@/features/cases/case-actions";
import { scoreVersions, versionReader } from "@/features/ideas/discussion";
import type { ReducedCase } from "@/features/cases/reducer";
import { raisedWith } from "@/features/cases/rows";
import { ideaContext } from "@/features/ideas/drafts";
import { readableLines } from "@/features/ideas/prompts";
import { SectionCard } from "@/components/ui/elements";
import styles from "./CaseLoop.module.css";

// v1 → v2 → ... with the score of each and ▲ on the dials that got better. The raiser writes the next one.
export function VersionsPanel({ c, mine }: { c: ReducedCase; mine: boolean }) {
  const look = useLook();
  const { f } = look;
  const act = useAct();
  const { showToast } = useShell();
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(c.title);
  const [body, setBody] = useState(c.body);
  const versions = versionsOf(look, c);
  // The raiser of an undecided case that is neither withdrawn nor merged; a discussion has the same Revise here.
  const ownInTalk = mine && c.status === "discussion" && !c.decided && c.withdrawn === null && c.merged === null;
  const canRevise = caseActions(c, look.me, look.role, look.S).revise || ownInTalk;
  if (versions.length < 2 && !canRevise) return null;
  const now = versions[versions.length - 1];
  // The draft scored live, against the version it would follow.
  const context = ideaContext(look.seed.routes, look.seed.goals, look.S.cases, look.seed.spend);
  const read = versionReader(context, c.id, { affected: standingOn(look, c), attachments: raisedWith(c).attachments });
  const draft = editing ? scoreVersions([now, { ...now, version: now.version + 1, title, body, overall: null }], read)[1] : null;
  const changed = body.trim() !== c.body.trim() || title.trim() !== c.title.trim();
  const post = async () => {
    if (!draft || !changed || !body.trim()) return;
    // A new version while a question is open also answers it, once the revision went through.
    const ok = await reviseThenAnswer(
      {
        revise: () => act.revise(c.id, body.trim(), title.trim() !== c.title ? title.trim() : undefined, draft.score),
        answer: (text) => act.answer(c.id, text),
      },
      draft.version, questionOpen(c),
    );
    if (!ok) return;
    setEditing(false);
    showToast(t("dashboard.loopPosted", { version: draft.version, from: now.score, to: draft.score }));
  };
  const open = () => { setTitle(c.title); setBody(c.body); setEditing(true); };
  return (
    <section aria-label={t("dashboard.loopVersions")}>
    <SectionCard title={t("dashboard.loopVersions")} name="versions"
      action={canRevise && !editing ? <button type="button" className={styles.soft} onClick={open}>{t("dashboard.loopRevise")}</button> : undefined}>
      <ol className={styles.versions}>
        {versions.map((v, i) => {
          const before = versions[i - 1];
          const delta = before ? v.score - before.score : 0;
          return (
            <li key={v.version} className={styles.version} data-now={i === versions.length - 1 ? "true" : undefined}>
              <span className={styles.vTag}>v{v.version}</span>
              <span className={styles.vBody}>
                <span className={styles.vTitle}>{v.title}</span>
                <span className={styles.small}>{v.by} · {f(v.day)}{v.up.length > 0 && <> · <span className={styles.up}>▲ {v.up.join(", ")}</span></>}</span>
              </span>
              <span className={styles.vScore}>
                {v.score}
                {before && delta !== 0 && (
                  <span className={styles.delta} data-down={delta < 0 ? "true" : undefined}>{delta > 0 ? "▲" : "▼"} {Math.abs(delta)}</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {versions.length > 1 && (
        <details className={styles.older}>
          <summary>{t("dashboard.loopReadEarlier")}</summary>
          {versions.slice(0, -1).map((v) => (
            <div key={v.version} className={styles.oldText}><span className={styles.k}>v{v.version}</span>{readableLines(v.body)}</div>
          ))}
        </details>
      )}
      {editing && draft && (
        <div className={styles.revise}>
          <label className={styles.k} htmlFor="revise-title">{t("dashboard.loopTitle")}</label>
          <input id="revise-title" className={styles.field} value={title} onChange={(e) => setTitle(e.target.value)} />
          <label className={styles.k} htmlFor="revise-body">{t("dashboard.loopTheIdea", { version: draft.version })}</label>
          <textarea id="revise-body" className={`${styles.field} ${styles.area}`} value={body} onChange={(e) => setBody(e.target.value)} rows={7} />
          <div className={styles.dials}>
            {draft.dials.map((d) => {
              const was = now.dials.find((x) => x.key === d.key)?.value ?? d.value;
              const way = d.value > was ? " ▲" : d.value < was ? " ▼" : "";
              return <span key={d.key} className={styles.dial} data-up={d.value > was ? "true" : undefined}>{d.label} {d.value}{way}</span>;
            })}
          </div>
          <span className={styles.small}>{t("dashboard.loopScoreLine", { from: now.score, to: draft.score })}</span>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={post} disabled={!changed || !body.trim()}>
              {t("dashboard.loopPostV", { version: draft.version })}
            </button>
            <button type="button" className={styles.soft} onClick={() => setEditing(false)}>{t("common.cancel")}</button>
          </div>
        </div>
      )}
    </SectionCard>
    </section>
  );
}
