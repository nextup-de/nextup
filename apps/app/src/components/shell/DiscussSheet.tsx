"use client";
import { useState } from "react";
import { useAct, useLook, useShell } from "@/components/workspace/contexts";
import { standingOn } from "@/components/dashboard/derive";
import { Btn } from "@/components/dashboard/shared/primitives";
import { versionText } from "@/features/ideas/discussion";
import type { ReducedCase } from "@/features/cases/reducer";
import { raisedWith } from "@/features/cases/rows";
import { benchmark } from "@/features/ideas/benchmarks";
import { ideaContext } from "@/features/ideas/drafts";
import { railOf } from "@/features/ideas/raise";
import { useT } from "@/i18n/client";
import { Frame } from "./Frame";
import { PeoplePicker } from "./PeoplePicker";
import { labelsOf, toggle } from "./pickList";
import { useSuggestions } from "./useSuggestions";
import base from "./InputSheet.module.css";

// ── Discuss first ──

export function DiscussSheet({ c }: { c: ReducedCase }) {
  const look = useLook();
  const { S, f } = look;
  const act = useAct();
  const { closeSheet, showToast } = useShell();
  const t = useT();
  const suggested = useSuggestions(c);
  // What the benchmark still misses, as the desk holder's first draft of "what is missing".
  const [missing, setMissing] = useState(() => {
    const bench = ideaContext(look.seed.routes, look.seed.goals, S.cases.filter((k) => k.id !== c.id), look.seed.spend);
    const parts = benchmark({ text: versionText(c), affected: standingOn(look, c), attachments: raisedWith(c).attachments }, bench).parts;
    const open = railOf(parts).filter((g) => g.status !== "clear").map((g, i) => (i ? g.need.toLowerCase() : g.need));
    return open.length ? open.join(", ") + "." : "";
  });
  const [picked, setPicked] = useState<string[]>([]);
  const R = S.rules, ok = missing.trim().length >= 4 && picked.length > 0;
  const confirm = () => {
    if (!ok) return;
    act.discuss(c.id, labelsOf(look.seed.seats, picked), missing.trim(), picked);
    closeSheet();
    showToast(t("shell.discussDone", { count: picked.length, date: f(S.day + R.discussEveryDays) }));
  };
  return (
    <Frame label={t("shell.discussLabel")}
      sub={t("shell.discussSub", { days: R.discussEveryDays, rounds: R.discussMaxRounds, from: c.from })}
      actions={<><Btn kind={ok ? "primary" : "disabled"} onClick={confirm}>{!missing.trim() ? t("shell.discussSayMissing") : !picked.length ? t("shell.discussInviteSomeone") : t("shell.discussStart", { count: picked.length })}</Btn><Btn fixed onClick={closeSheet}>{t("shell.cancel")}</Btn></>}>
      <div className={base.textLabel}>{t("shell.discussMissing")}</div>
      <textarea className={base.textarea} value={missing} onChange={(e) => setMissing(e.target.value)} rows={2} placeholder={t("shell.discussMissingPlaceholder")} aria-label={t("shell.discussMissing")} />
      <PeoplePicker suggested={suggested} picked={picked} onToggle={(n) => setPicked((p) => toggle(p, n))} skip={[c.fromUserId, look.me.userId]} />
    </Frame>
  );
}
