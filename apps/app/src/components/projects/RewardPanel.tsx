"use client";
// The reward by the company's own rule, once one is due: recorded by a manager, then claimed by the raiser.
import { useState } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { Pill } from "@/components/dashboard/shared/primitives";
import { Fold } from "@/components/ui/elements";
import { suggestedReward } from "@/features/loop/rules";
import type { ReducedProject } from "@/features/projects/types";
import { euros, rewardRuleText, rewardShown } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { measureView } from "@/features/projects/measure-view";
import { idViewerOf } from "@/components/workspace/viewer";
import { useRights, useSend } from "./parts";
import { num } from "./measureInput";
import styles from "./Projects.module.css";

export function RewardPanel({ p }: { p: ReducedProject }) {
  const viewer = useViewer();
  const { persona, actorUserId } = viewer;
  const { S, f } = useWorkspace();
  const act = useAct();
  const t = useT();
  const locale = useLocale();
  const r = useRights(p);
  const send = useSend(p);
  const rule = S.rules.reward;
  const [saving, setSaving] = useState("");
  const [amount, setAmount] = useState<string | null>(null); // null: still the rule's suggestion
  const [note, setNote] = useState("");
  if (!rewardShown(S.rules)) return null;
  // Not drawn before a reward is due (DESIGN_RULES §9): no "a reward is due after…" and no "this company gives none".
  if (!p.reward && !p.rewardDue) return null;

  const suggested = suggestedReward(rule, num(saving));
  const takesAmount = rule.kind === "fixed" || rule.kind === "share";
  const shown = amount ?? (suggested !== null ? String(suggested) : "");
  const shownAmount = takesAmount ? num(shown) : null;
  const handle = persona.who.handle;
  const anon = handle !== null && actorUserId !== null && p.authorUserIds.includes(actorUserId);
  // While a reward is due, recognition is due by a date: the one due line.
  const recognitionDay = measureView(p, S, idViewerOf(viewer), S.day).recognitionDueDay;
  const record = (e: React.FormEvent) => {
    e.preventDefault();
    send("project.rewarded", {}, () => act.project.reward(p.id, rule.kind, shownAmount ?? undefined, note.trim() || undefined));
  };

  return (
    <section className={styles.panel} aria-labelledby={"reward-" + p.id}>
      <h2 id={"reward-" + p.id} className={styles.h2}>{t("projects.rewardTitle")}</h2>
      {p.reward ? (
        <>
          <div className={styles.checkHead}>
            <span className={styles.big}>{p.reward.amount !== null ? euros(p.reward.amount, locale) : p.reward.rule === "thanks" ? t("projects.ruleThanks") : p.reward.rule}</span>
            {p.claimed && <Pill tone="soft">{t("projects.rewardClaimedChip")}</Pill>}
            {!p.claimed && r.claim && (
              <button type="button" className={`nh-btn nh-btn-primary nh-btn-sm ${styles.checkMove}`} title={anon && handle ? t("projects.claimAnon", { handle }) : undefined}
                onClick={() => send("project.claimed", {}, () => act.project.claim(p.id))}>{t("projects.claimBtn")}</button>
            )}
          </div>
          <Fold summary={t("projects.checkDetails")} name="reward-details">
            <span className={styles.muted}>{t("projects.rewardRecorded", { day: f(p.reward.day), name: p.reward.by })}{p.reward.note ? ": " + p.reward.note : ""}</span>
            {p.claimed && <span className={styles.muted}>{t("projects.rewardClaimed", { day: f(p.claimed.day) })}</span>}
          </Fold>
        </>
      ) : r.reward ? (
        <form className={styles.form} aria-label={t("projects.move_reward")} onSubmit={record}>
          {recognitionDay !== null && <p className={styles.checkLine} data-testid="recognition-due">{t("projectResult.recognitionDue", { date: f(recognitionDay) })}</p>}
          <span className={styles.actionRow}>
            <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm">{shownAmount !== null ? t("projects.recordRewardAmount", { amount: euros(shownAmount, locale) }) : t("projects.move_reward")}</button>
          </span>
          <Fold summary={t("projects.rewardChange")} name="reward-change">
            <span className={styles.muted}>{t("projects.rewardDueYours", { rule: rewardRuleText(rule, locale) })}</span>
            {rule.kind === "share" && (
              <label className="nh-field">
                <span className="nh-label">{t("projects.yearlySaving")}</span>
                <input className={`nh-input ${styles.input}`} inputMode="decimal" value={saving} onChange={(e) => { setSaving(e.target.value); setAmount(null); }} />
              </label>
            )}
            {takesAmount && (
              <label className="nh-field">
                <span className="nh-label">{t("projects.amount")}</span>
                <input className={`nh-input ${styles.input}`} inputMode="decimal" value={shown} onChange={(e) => setAmount(e.target.value)} />
              </label>
            )}
            <label className="nh-field">
              <span className="nh-label">{t("projects.noteOptional")}</span>
              <input className={`nh-input ${styles.input}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("projects.notePlaceholder")} />
            </label>
          </Fold>
        </form>
      ) : recognitionDay !== null ? (
        <p className={styles.checkLine} data-testid="recognition-due">{t("projectResult.recognitionDue", { date: f(recognitionDay) })}</p>
      ) : (
        <p className={styles.checkLine}>{t("projects.rewardDueCompany", { rule: rewardRuleText(rule, locale) })}</p>
      )}
    </section>
  );
}
