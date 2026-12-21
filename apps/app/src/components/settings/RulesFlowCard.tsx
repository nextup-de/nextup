"use client";
// Rules card: the loop rules (fast lane, check-in, rounds, measure days, tolerance, reward).
import { useState } from "react";
import type { RulesForm as Values } from "@/features/settings/company-forms";
import type { RewardKind } from "@/features/loop/rules";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { MeasureDays } from "./MeasureDays";
import { RulesFoot } from "./RulesFoot";
import { Num } from "./RulesNum";
import { Card, Row } from "./SettingsParts";
import type { RulesState } from "./useRulesForm";
import s from "./settings.module.css";

const REWARDS: RewardKind[] = ["none", "thanks", "fixed", "share"];
const rewardLabel = (k: RewardKind) => `settingsCompany.reward${k[0].toUpperCase()}${k.slice(1)}` as MessageKey;

export function RulesFlowCard({ v, loop }: { v: RulesState; loop: Values["loop"] }) {
  const t = useT();
  const { err } = v;
  const [kind, setKind] = useState<RewardKind>(loop.reward.kind);
  const days = t("settingsCompany.daysUnit");
  return (
    <Card title={t("settingsCompany.cardFlow")}>
      <Row id="fastLaneEur" label={t("settingsCompany.fastLane")} wide help={t("settingsCompany.fastLaneHelp")} error={err("fastLaneEur")}>
        <div className={s.inline}><Num id="fastLaneEur" tid="fast-lane" size="money" value={loop.fastLaneEur} invalid={Boolean(err("fastLaneEur"))} /><span className={s.unit}>€</span></div>
      </Row>
      <Row id="discussEveryDays" label={t("settingsCompany.checkIn")} wide error={err("discussEveryDays")}>
        <div className={s.inline}><Num id="discussEveryDays" tid="check-in-days" value={loop.discussEveryDays} invalid={Boolean(err("discussEveryDays"))} /><span className={s.unit}>{days}</span></div>
      </Row>
      <Row id="discussMaxRounds" label={t("settingsCompany.rounds")} wide help={t("settingsCompany.roundsHelp")} error={err("discussMaxRounds")}>
        <Num id="discussMaxRounds" tid="max-rounds" value={loop.discussMaxRounds} invalid={Boolean(err("discussMaxRounds"))} />
      </Row>
      <Row label={t("settingsCompany.measureProject")} wide error={err("measureDays")}>
        <MeasureDays initial={loop.measureDays} unit={days} />
      </Row>
      <Row id="tolerancePct" label={t("settingsCompany.unchanged")} wide help={t("settingsCompany.unchangedHelp")} error={err("tolerancePct")}>
        <div className={s.inline}><Num id="tolerancePct" tid="tolerance" value={loop.tolerancePct} invalid={Boolean(err("tolerancePct"))} /><span className={s.unit}>%</span></div>
      </Row>
      <Row id="rewardRule" label={t("settingsCompany.reward")} wide error={err("rewardRule")}>
        <select className={s.input} id="rewardRule" name="rewardRule" value={kind} onChange={(e) => setKind(e.target.value as RewardKind)} data-testid="settings-rules-reward">
          {REWARDS.map((r) => <option key={r} value={r}>{t(rewardLabel(r))}</option>)}
        </select>
      </Row>
      {kind === "fixed" ? (
        <Row id="rewardAmountEur" label={t("settingsCompany.rewardAmount")} wide error={err("rewardAmountEur")}>
          <Num id="rewardAmountEur" tid="reward-amount" size="money" value={loop.reward.amount ?? ""} />
        </Row>
      ) : null}
      {kind === "share" ? (
        <>
          <Row id="rewardSharePct" label={t("settingsCompany.rewardShareLabel")} wide error={err("rewardSharePct")}>
            <Num id="rewardSharePct" tid="reward-share" value={loop.reward.sharePct ?? ""} />
          </Row>
          <Row id="rewardCapEur" label={t("settingsCompany.rewardCap")} wide help={t("settingsCompany.rewardCapHint")} error={err("rewardCapEur")}>
            <Num id="rewardCapEur" tid="reward-cap" size="money" value={loop.reward.capEur ?? ""} />
          </Row>
        </>
      ) : null}
      <RulesFoot v={v} />
    </Card>
  );
}
