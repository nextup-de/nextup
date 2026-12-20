"use client";
// One person in the Members table: name and mail, department, app role (a select unless it is you or the person
// is inactive), seats, how they sign in, and the ··· menu.
import { ROLES } from "@/config/roles";
import { useFormat, useT } from "@/i18n/client";
import type { MemberRow } from "@/server/actions/members";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import { MemberIds } from "./MemberIds";
import { MemberRowMenu } from "./MemberRowMenu";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";
import styles from "./MembersView.module.css";

type Props = { v: MembersState; m: MemberRow; slug: string; me: string; demo?: boolean };

export function MemberListRow({ v, m, slug, me, demo }: Props) {
  const t = useT();
  const format = useFormat();
  const when = (iso: string) => format.date(iso, "day");
  return (
    <li className={styles.row} data-inactive={m.active ? undefined : ""} data-testid={`settings-member-${m.id}`}>
      <span className={styles.who}>
        <PersonFace name={m.name} />
        <span className={styles.whoText}>
          <strong>{m.name}{m.id === me ? <span className={s.mute}> ({t("settings.you")})</span> : null}</strong>
          <span className={styles.sub}>{m.pseudonymisedAt ? t("privacyPerson.rowPseudonymised", { date: when(m.pseudonymisedAt) }) : m.active ? m.email : t("settings.inactive")}</span>
        </span>
      </span>
      <span className={styles.cell} data-label={t("settings.colDept")}>{m.dept ? <DeptChip name={m.dept} /> : "–"}</span>
      <span className={styles.cell} data-label={t("settings.colRole")}>
        {m.id === me || !m.active ? <span className={styles.roleText}>{m.role}</span> : (
          <form action={v.setRole}>
            <MemberIds slug={slug} id={m.id} />
            <select className={`${s.input} ${styles.roleSelect}`} name="role" defaultValue={m.role} aria-label={t("settings.roleOf", { name: m.name })}
              disabled={v.saving || demo} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </form>
        )}
      </span>
      <span className={styles.cell} data-label={t("settings.colSeats")}>
        {m.seats.length === 0 ? "–" : (
          <button type="button" className={styles.seatLink} onClick={() => v.setSeatsFor(m)}>
            {m.seats[0].label}{m.seats.length > 1 ? <span className={s.mute}> +{m.seats.length - 1}</span> : null}
          </button>
        )}
      </span>
      <span className={`${styles.cell} ${styles.sub}`} data-label={t("settings.colSignIn")}>
        {m.held ? t("settingsSetupOpen.heldBadge") : m.microsoft ? t("settings.microsoft") : m.codeIssuedAt ? t("settings.codeSince", { date: when(m.codeIssuedAt) }) : t("settings.noCode")}
      </span>
      {m.id === me && !m.active ? <span /> : <MemberRowMenu v={v} m={m} slug={slug} me={me} demo={demo} />}
    </li>
  );
}
