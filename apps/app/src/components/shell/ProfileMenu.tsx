"use client";
// The profile button and its menu: who is signed in, their own numbers, their pages and the way out.
import Link from "next/link";
import { mineRows } from "@/components/dashboard/derive";
import { useLook, useShell, useShellState } from "@/components/workspace/contexts";
import type { Look } from "@/components/workspace/types";
import { adminMenuLinks } from "@/config/nav";
import type { T } from "@/i18n";
import { useT } from "@/i18n/client";
import styles from "./SimpleShell.module.css";

/**
 * Profile numbers per role: what this person sent (member), what they decided (leader). What waits on someone is the bar's badge, so the
 * menu does not count it again (DESIGN_RULES §9); a manager gets none.
 */
function statsOf(look: Look, t: T): [number, string][] {
  if (look.role === "manager") return [];
  if (look.role === "leader") {
    const decided = look.D.cases.filter((c) => look.actorUserId !== null && c.decided?.byUserId === look.actorUserId).length;
    return [[decided, t("shell.statDecided")]];
  }
  const mine = mineRows(look);
  return [[mine.length, t("shell.statRaised")], [mine.filter((m) => m.status === "Shipped").length, t("shell.statShipped")]];
}

export function ProfileMenu() {
  const look = useLook();
  const { setPop, togglePop } = useShell();
  const { pop } = useShellState();
  const t = useT();
  const { tenant, role, persona, actor, email, logout } = look;
  const who = persona.who;
  const anon = actor !== who.name; // the employee posts under a handle
  const open = pop === "me";
  const stats = open ? statsOf(look, t).filter(([n]) => n > 0) : [];
  const links = [
    { key: "shell.myProfile", href: tenant.prefix + "/profile" },
    // Members and leaders raise things; a manager has nothing sent to look at.
    ...(role !== "manager" ? [{ key: "shell.whatISent", href: tenant.prefix + "/team" } as const] : []),
    // Bug reports need the database - the offline demo has none.
    ...adminMenuLinks({ role, serverMode: look.serverMode, prefix: tenant.prefix, consoleHref: tenant.consoleHref ?? null }),
  ] as const;

  return (
    <>
      <button type="button" className={styles.avatar} data-open={open ? "true" : undefined} onClick={() => togglePop("me")}
        aria-label={t("shell.profile")} title={who.name + " · " + who.line}>
        {who.ini}
      </button>
      {open && (
        <div className={styles.me} role="dialog" aria-label={t("shell.profile")}>
          <div className={styles.meHead}>
            <span className={styles.meAvatar}>{who.ini}</span>
            <span className={styles.meText}>
              <span className={styles.meName}>{who.name}</span>
              <span className={styles.meLine}>{who.line}</span>
              {email && <span className={styles.meLine}>{email}</span>}
              {/* Only worth a line when it differs from the name: the employee posts under a handle. */}
              {anon && <span className={styles.meLine}>{t("shell.othersSeeYouAs", { handle: actor })}</span>}
            </span>
          </div>
          {stats.length > 0 && (
            <div className={styles.meStats}>
              {stats.map(([n, label]) => <span key={label}><strong>{n}</strong> {label}</span>)}
            </div>
          )}
          <div className={styles.meFoot}>
            <span className={styles.meLinks}>
              {links.map((l) => (
                <Link key={l.key} href={l.href} className={styles.meLink} onClick={() => setPop(null)}>{t(l.key)} <span aria-hidden="true">→</span></Link>
              ))}
            </span>
            <button type="button" className={styles.logout} onClick={logout}>{t("shell.logOut")}</button>
          </div>
        </div>
      )}
    </>
  );
}
