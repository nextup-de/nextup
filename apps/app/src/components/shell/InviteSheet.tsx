"use client";
import { useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { Btn } from "@/components/dashboard/shared/primitives";
import type { ReducedCase } from "@/features/cases/reducer";
import { useT } from "@/i18n/client";
import { Frame } from "./Frame";
import { PeoplePicker } from "./PeoplePicker";
import { labelsOf, toggle } from "./pickList";
import { useSuggestions } from "./useSuggestions";

// ── Invite more ──

export function InviteSheet({ c }: { c: ReducedCase }) {
  const ctx = useDemo();
  const { act, closeSheet, showToast } = ctx;
  const t = useT();
  const already = c.discussion?.invited ?? [];
  const alreadyIds = c.discussion?.invitedUserIds ?? [];
  const suggested = useSuggestions(c).filter((s) => !alreadyIds.includes(s.userId));
  const [picked, setPicked] = useState<string[]>([]);
  const ok = picked.length > 0;
  const confirm = () => {
    if (!ok) return;
    act.invite(c.id, labelsOf(ctx.seed.seats, picked), picked);
    closeSheet();
    showToast(t("shell.inviteDone", { names: labelsOf(ctx.seed.seats, picked).join(", "), count: picked.length }));
  };
  return (
    <Frame label={t("shell.inviteLabel")} sub={already.length ? t("shell.inviteIn", { names: already.join(", "), from: c.from }) : t("shell.inviteNobody")}
      actions={<><Btn kind={ok ? "primary" : "disabled"} onClick={confirm}>{ok ? t("shell.inviteButton", { count: picked.length }) : t("shell.invitePick")}</Btn><Btn fixed onClick={closeSheet}>{t("shell.cancel")}</Btn></>}>
      <PeoplePicker suggested={suggested} picked={picked} onToggle={(n) => setPicked((p) => toggle(p, n))} skip={[c.fromUserId, ctx.me.userId, ...alreadyIds]} />
    </Frame>
  );
}
