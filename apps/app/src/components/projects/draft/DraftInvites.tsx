"use client";
// Invitations to a project: invite by person and role, see every invitation with its state, answer your own, and the
// roles the template suggests as open slots. One part for two places: the draft page, and the Team tab of a
// project that has started, where the draft page is gone but a sponsor can still be named. An inbox link lands on the
// response itself (#invite-<id>).
import { useState } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { hasClosedAudience } from "@/features/cases/visibility";
import { pendingInviteOf } from "@/features/projects/draft";
import type { InviteRole, ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { peopleOf } from "@/components/workspace/viewer";
import { useRights, useSend } from "../parts";
import styles from "./Draft.module.css";
import { InviteRow } from "./InviteRow";
import { nameInitials } from "@/lib/utils/format";

const ROLES: readonly InviteRole[] = ["sponsor", "colead", "member", "contributor", "follower"];

/** `bare`: inside a team block that has its own title: no second heading and no line about nobody invited yet. */
export function InvitePanel({ p, bare = false }: { p: ReducedProject; bare?: boolean }) {
  const { seed, S } = useWorkspace();
  const { actorUserId } = useViewer();
  const act = useAct();
  const t = useT();
  const r = useRights(p);
  const send = useSend(p);
  const [who, setWho] = useState("");
  const [role, setRole] = useState<InviteRole>("member");
  const nameOf = (userId: string) => seed.seats.find((s) => s.userId === userId)?.label ?? userId;
  const mayInvite = r.check("project.invited", { userId: "-", role: "member" }).ok;
  // Not everyone can be asked to co-lead (a sponsor, a manager): then it is not offered.
  const roles = who ? ROLES.filter((x) => x !== "colead" || r.check("project.invited", { userId: who, role: x }).ok) : ROLES;
  const asked = roles.includes(role) ? role : "member";
  const people = peopleOf(seed.seats).filter((x) => x.userId !== p.leadUserId);
  // Inviting someone on a private or custom idea lets them read it.
  const closed = S.cases.some((c) => p.sources.includes(c.id) && hasClosedAudience(c));
  const mine = pendingInviteOf(p, actorUserId);

  return (
    <section className={styles.section} aria-labelledby={"invites-" + p.id}>
      <h2 id={"invites-" + p.id} className={bare ? "nh-sr" : styles.h2}>{t("projectDraft.teamTitle")}</h2>
      {!bare && p.invites.length === 0 && p.followerUserIds.length === 0 && <p className={styles.muted}>{t("projectDraft.teamNone")}</p>}
      <ul className={styles.list}>
        {p.invites.map((i) => (
          <InviteRow key={i.id} p={p} invite={i} name={nameOf(i.userId)} focus={mine?.id === i.id} />
        ))}
        {p.followerUserIds.map((u) => (
          <li key={"f:" + u} className={styles.row}>
            <span className={styles.avatar} aria-hidden="true">{nameInitials(nameOf(u))}</span>
            <span className={styles.grow}>{nameOf(u)} · {t("projectDraft.role_follower")}</span>
            <span className={styles.state} data-state="accepted">{t("projectDraft.teamAsFollower")}</span>
          </li>
        ))}
      </ul>
      {mayInvite && (
        <form
          className={styles.inline}
          aria-label={t("projectDraft.teamInvite")}
          onSubmit={(e) => {
            e.preventDefault();
            if (who && send("project.invited", { userId: who, role: asked }, () => act.project.invite(p.id, who, asked))) setWho("");
          }}
        >
          <select className={`nh-input nh-select ${styles.input} ${styles.grow}`} value={who} onChange={(e) => setWho(e.target.value)} aria-label={t("projectDraft.teamPerson")}>
            <option value="">{t("projectDraft.teamPickPerson")}</option>
            {people.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          <select className={`nh-input nh-select ${styles.input}`} value={asked} onChange={(e) => setRole(e.target.value as InviteRole)} aria-label={t("projectDraft.teamRole")}>
            {roles.map((x) => <option key={x} value={x}>{t(("projectDraft.role_" + x) as "projectDraft.role_member")}</option>)}
          </select>
          <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!who}>{t("projectDraft.teamInvite")}</button>
        </form>
      )}
      {mayInvite && closed && <p className={styles.warn} role="note">{t("projectDraft.teamWarn")}</p>}
    </section>
  );
}
