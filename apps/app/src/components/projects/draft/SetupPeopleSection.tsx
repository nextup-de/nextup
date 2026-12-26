"use client";
// The Set up window's people: find someone, the ones the idea suggests, and who is asked with which role (SetupDialog).
import { useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import { isHandle } from "@/lib/utils/format";
import { hasClosedAudience } from "@/features/cases/visibility";
import { affectedOn } from "@/features/cases/selectors";
import type { InviteRole, ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { peopleOf } from "@/components/workspace/viewer";
import { ROLES } from "./setupWindow";
import styles from "./SetupDialog.module.css";
import type { SetupState } from "./useSetupDialog";

export function SetupPeopleSection({ p, s }: { p: ReducedProject; s: SetupState }) {
  const { seed, S, log } = useWorkspace();
  const t = useT();
  const { check, guests, setGuests, find, setFind, change } = s;
  // Asking someone on a private or custom idea lets them read it, as the draft's Team step says.
  const closed = S.cases.some((c) => p.sources.includes(c.id) && hasClosedAudience(c));
  const people = peopleOf(seed.seats);
  const taken = new Set([p.leadUserId, ...p.memberUserIds, ...p.followerUserIds, ...p.invites.filter((i) => i.state === "pending" || i.state === "accepted").map((i) => i.userId), ...guests.map((g) => g.userId)]);
  const q = find.trim().toLowerCase();
  const hits = q ? people.filter((x) => !taken.has(x.userId) && x.name.toLowerCase().includes(q)).slice(0, 5) : [];

  // Who raised the idea or commented on it under their own name; a handle names nobody, so it suggests nobody.
  const spoke = new Map<string, "setupRaised" | "setupCommented" | "setupSupported">();
  for (const c of S.cases.filter((x) => p.sources.includes(x.id))) {
    for (const e of c.history) {
      const why = e.type === "case.raised" ? "setupRaised" : e.type === "case.commented" ? "setupCommented" : null;
      if (why && e.actorUserId && !isHandle(e.actor) && !(isHandle(c.from) && e.actorUserId === c.fromUserId) && !spoke.has(e.actorUserId)) spoke.set(e.actorUserId, why);
    }
  }
  // And who stands behind it in Explore (Paper "Set up · 5b suggested from the feed").
  for (const id of p.sources) for (const a of affectedOn(log, id)) if (a.userId && !spoke.has(a.userId)) spoke.set(a.userId, "setupSupported");
  const suggested = q ? [] : people.filter((x) => spoke.has(x.userId) && !taken.has(x.userId)).slice(0, 5);
  // "Add all as Viewer": everyone suggested, as followers who read along.
  const askAll = () => change(() => { setGuests([...guests, ...suggested.map((x) => ({ ...x, role: "follower" as InviteRole }))]); setFind(""); });
  const ask = (x: { userId: string; name: string }) => change(() => { setGuests([...guests, { ...x, role: "member" }]); setFind(""); });

  return (
    <section className={styles.section} aria-labelledby="setup-people">
      <h3 id="setup-people" className={styles.h3}>{t("projectDraft.setupPeople")}</h3>
      <input className="nh-input" value={find} placeholder={t("projectDraft.setupFind")} aria-label={t("projectDraft.setupFind")} onChange={(e) => setFind(e.target.value)} />
      {hits.length > 0 && (
        <ul className={styles.rows} aria-label={t("projectDraft.setupFind")}>
          {hits.map((x) => (
            <li key={x.userId}><button type="button" className={styles.hit} onClick={() => ask(x)}><PersonFace name={x.name} size="sm" />{x.name}</button></li>
          ))}
        </ul>
      )}
      {suggested.length > 0 && (
        <ul className={styles.chips} aria-label={t("projectDraft.setupSuggested")}>
          {suggested.map((x) => <li key={x.userId}><button type="button" className={styles.pick} onClick={() => ask(x)}>+ {x.name} · {t(`projectDraft.${spoke.get(x.userId) ?? "setupCommented"}`)}</button></li>)}
          {suggested.length > 1 && <li><button type="button" className={styles.pick} onClick={askAll} data-testid="setup-add-all">{t("projectDraft.setupAddAll", { n: suggested.length })}</button></li>}
        </ul>
      )}
      {q !== "" && hits.length === 0 && <p className={styles.sub}>{t("projectDraft.setupNobody")}</p>}
      <ul className={styles.rows}>
        <li className={styles.row}><PersonFace name={p.lead} size="sm" /><span className={styles.name}>{p.lead}</span><span className={styles.sub}>{t("projects.leadTag")}</span></li>
        {guests.map((g) => (
          <li key={g.userId} className={styles.row} data-testid="setup-guest">
            <PersonFace name={g.name} size="sm" />
            <span className={styles.name}>{g.name}</span>
            <select className={`nh-input nh-select ${styles.role}`} value={g.role} aria-label={t("projectDraft.setupRoleOf", { name: g.name })} onChange={(e) => change(() => setGuests(guests.map((y) => (y.userId === g.userId ? { ...y, role: e.target.value as InviteRole } : y))))}>
              {ROLES.filter((x) => x !== "colead" || check("project.invited", { userId: g.userId, role: x }).ok).map((x) => <option key={x} value={x}>{t(("projectDraft.role_" + x) as "projectDraft.role_member")}</option>)}
            </select>
            <button type="button" className={styles.x} aria-label={t("projectDraft.setupRemove", { name: g.name })} onClick={() => change(() => setGuests(guests.filter((y) => y.userId !== g.userId)))}>×</button>
          </li>
        ))}
      </ul>
      {closed && <p className={styles.warn} role="note">{t("projectDraft.teamWarn")}</p>}
    </section>
  );
}
