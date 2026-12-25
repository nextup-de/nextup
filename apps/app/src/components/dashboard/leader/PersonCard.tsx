"use client";
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { personHref } from "@/features/people/links";
import type { Person } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { DeptChip } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import { Chevron, Sparkle } from "./ideaIcons";

// The small profile: who, where, how to reach them. The profile page does not exist yet, so the
// button says so instead of going nowhere.
export function PersonCard({ p, why, userId }: { p: Person; why?: string | null; userId?: string | null }) {
  const { href, tenant } = useWorkspace();
  const profile = userId ? personHref(tenant, userId) : null;
  const t = useT();
  if (p.anonymous) return (
    <>
      <div className={styles.popHead}>
        <span className={styles.popAvatar}>?</span>
        <span className={styles.popWho}><span className={styles.popName}>{p.name}</span><span className={styles.popRole}>{p.dept}</span></span>
      </div>
      <span className={styles.small}>{t("leader.anonymousNote")}</span>
    </>
  );
  return (
    <>
      <div className={styles.popHead}>
        <span className={styles.popAvatar} data-avatar={avatarTone(p.name)}>{faceInitials(p.name)}</span>
        <span className={styles.popWho}><span className={styles.popName}>{p.name}</span><span className={styles.popRole}>{p.role}</span></span>
      </div>
      <dl className={styles.popGrid}>
        {p.dept ? <><dt>{t("leader.department")}</dt><dd><DeptChip name={p.dept} /></dd></> : null}
        {p.location ? <><dt>{t("leader.location")}</dt><dd>{p.location}</dd></> : null}
        {p.email ? <><dt>{t("leader.email")}</dt><dd><a className={styles.mail} href={"mailto:" + p.email}>{p.email}</a></dd></> : null}
      </dl>
      {why && <div className={styles.aiWhy}><Sparkle /><span>{why}</span></div>}
      {profile && <Link className={styles.profileBtn} href={href(profile)}>
        {t("leader.viewProfile")}<Chevron />
      </Link>}
    </>
  );
}
