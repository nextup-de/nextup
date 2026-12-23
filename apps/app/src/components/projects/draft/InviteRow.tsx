"use client";
// One invitation with its state, and for the person asked the answer to it (InvitePanel). An inbox link lands here
// (#invite-<id>).
import { useEffect, useRef, useState } from "react";
import { useAct, useViewer } from "@/components/workspace/contexts";
import type { Invite, ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useRights, useSend } from "../parts";
import styles from "./Draft.module.css";
import { nameInitials } from "@/lib/utils/format";

export function InviteRow({ p, invite, name, focus }: { p: ReducedProject; invite: Invite; name: string; focus: boolean }) {
  const { actorUserId } = useViewer();
  const act = useAct();
  const t = useT();
  const r = useRights(p);
  const send = useSend(p);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const ref = useRef<HTMLLIElement>(null);
  // Declining stays possible where taking is refused (a manager asked to co-lead).
  const may = (take: boolean) => r.check("project.invite.answered", { inviteId: invite.id, userId: invite.userId, take }).ok;
  const mayAnswer = invite.state === "pending" && actorUserId !== null && invite.userId === actorUserId && may(false);
  // The inbox link ends in #invite-<id>: bring that response into view.
  useEffect(() => {
    if (typeof window === "undefined" || !ref.current) return;
    if (decodeURIComponent(window.location.hash.slice(1)) === "invite-" + invite.id) ref.current.scrollIntoView({ block: "center" });
  }, [invite.id]);
  const role = t(("projectDraft.role_" + invite.role) as "projectDraft.role_member");
  const answer = (take: boolean) =>
    send("project.invite.answered", { inviteId: invite.id, userId: invite.userId, take, ...(!take && reason.trim() ? { reason: reason.trim() } : {}) },
      () => act.project.answerInvite(p.id, invite.id, invite.userId, take, reason.trim() || undefined));

  return (
    <li ref={ref} id={"invite-" + invite.id} className={styles.rowBlock} data-focus={focus ? "true" : undefined}>
      <div className={styles.row}>
        <span className={styles.avatar} aria-hidden="true">{nameInitials(name)}</span>
        <span className={styles.grow}>{name} · {role}</span>
        <span className={styles.state} data-state={invite.state}>{t(("projectDraft.inviteState_" + invite.state) as "projectDraft.inviteState_pending")}</span>
      </div>
      {invite.state === "declined" && invite.reason && <p className={styles.muted}>{invite.reason}</p>}
      {mayAnswer && (
        <div className={styles.answer} role="group" aria-label={t("projectDraft.inviteYou", { role })}>
          <p className={styles.strong}>{t("projectDraft.inviteYou", { role })}</p>
          {!declining ? (
            <span className={styles.actionRow}>
              {may(true) && <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" onClick={() => answer(true)}>{t("projectDraft.inviteAccept")}</button>}
              <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => setDeclining(true)}>{t("projectDraft.inviteDecline")}</button>
            </span>
          ) : (
            <form className={styles.inline} onSubmit={(e) => { e.preventDefault(); answer(false); }}>
              <input className={`nh-input ${styles.input} ${styles.grow}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("projectDraft.inviteDeclineWhy")} aria-label={t("projectDraft.inviteDeclineWhy")} maxLength={500} autoFocus />
              <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm">{t("projectDraft.inviteDeclineSend")}</button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}
