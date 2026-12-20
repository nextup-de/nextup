"use client";
// The Members table: search and filters, one row per person, a ··· menu per row (new code, seats,
// second factor, deactivate / delete), and a drawer to add or invite a person. Every button posts a
// server action from src/server/actions/members.ts; a login code comes back once and is shown once.
// State lives in useMembersView; rows, notices and dialogs are the Member* files next to this one.
import { ROLES } from "@/config/roles";
import { memberPrivacyActions } from "@/features/privacy/member-menu";
import { useFormat, useT } from "@/i18n/client";
import type { MemberRow, SeatLabel } from "@/server/actions/members";
import { MemberAddDrawer } from "./MemberAddDrawer";
import { MemberEditDialog } from "./MemberEditDialog";
import { MemberListRow } from "./MemberListRow";
import { MemberNotices } from "./MemberNotices";
import { MemberRemoveDialog } from "./MemberRemoveDialog";
import { MemberSeatsDialog } from "./MemberSeatsDialog";
import { PersonExportDialog } from "./PersonExportDialog";
import { PseudonymiseDialog } from "./PseudonymiseDialog";
import { SettingsHead } from "./SettingsParts";
import { TotpResetDialog } from "./TotpResetDialog";
import { useMembersView } from "./useMembersView";
import s from "./settings.module.css";
import styles from "./MembersView.module.css";

type Props = { slug: string; me: string; members: MemberRow[]; freeSeats: SeatLabel[]; demo?: boolean; showHead?: boolean };

export function MembersView({ slug, me, members, freeSeats, demo, showHead = true }: Props) {
  const t = useT();
  const format = useFormat();
  const v = useMembersView({ slug, members, demo });
  const { setAdding, query, setQuery, roleFilter, setRoleFilter, status, setStatus, seatsFor, asking, exporting, editing, pseudonymising, askingTotp } = v;

  const q = query.trim().toLowerCase();
  const shown = members.filter((m) =>
    (!q || m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q))
    && (!roleFilter || m.role === roleFilter)
    && (status === "all" || (status === "active") === m.active));
  const active = members.filter((m) => m.active).length;
  const seatsShown = seatsFor ? members.find((m) => m.id === seatsFor.id) ?? seatsFor : null;

  return (
    <div className={s.page} data-testid="settings-members">
      <div className={s.headRow}>
        {showHead ? <SettingsHead title={t("settings.membersTitle")} lede={t("settings.membersSummary", { people: format.number(members.length), active: format.number(active) })} /> : <span />}
        <span className={styles.headButtons}>
          <button type="button" className={s.soft} onClick={() => setAdding("add")} data-testid="settings-members-open-add">{t("settings.addBtn")}</button>
          <button type="button" className={s.save} onClick={() => setAdding("invite")} data-testid="settings-members-open-invite">{t("settings.inviteBtn")}</button>
        </span>
      </div>
      {demo ? <p className={s.cardHint} data-testid="settings-demo-note">{t("settingsCompany.demoData")}</p> : null}
      <p className={s.cardHint}>{members.some((m) => m.microsoft) ? t("settings.hintCodeMicrosoft") : t("settings.hintCode")} {t("settings.hintNewCode")}</p>

      <MemberNotices v={v} />

      <div className={styles.toolbar}>
        <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("settings.searchMembers")} aria-label={t("settings.searchMembers")} />
        <select className={`${s.input} ${styles.filter}`} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label={t("settings.filterRole")}>
          <option value="">{t("settings.filterAllRoles")}</option>
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select className={`${s.input} ${styles.filter}`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label={t("settings.filterStatus")}>
          <option value="all">{t("settings.statusAll")}</option>
          <option value="active">{t("settings.statusActive")}</option>
          <option value="inactive">{t("settings.statusInactive")}</option>
        </select>
      </div>

      {members.length <= 1 ? (
        <section className={`${s.card} ${styles.empty}`}>
          <h2 className={s.cardTitle}>{t("settings.onlyYouTitle")}</h2>
          <p className={s.cardHint}>{t("settings.onlyYouText")}</p>
        </section>
      ) : null}

      <section className={`${s.card} ${styles.tableCard}`}>
        <div className={`${styles.row} ${styles.th}`} aria-hidden="true">
          <span>{t("settings.colPerson")}</span><span>{t("settings.colDept")}</span><span>{t("settings.colRole")}</span>
          <span>{t("settings.colSeats")}</span><span>{t("settings.colSignIn")}</span><span />
        </div>
        {shown.length === 0 ? <p className={styles.noMatch}>{t("settings.noMatch", { q: query })}</p> : null}
        <ul className={styles.list}>
          {shown.map((m) => <MemberListRow key={m.id} v={v} m={m} slug={slug} me={me} demo={demo} />)}
        </ul>
      </section>

      <MemberAddDrawer v={v} slug={slug} demo={demo} />
      {seatsShown ? <MemberSeatsDialog v={v} person={seatsShown} slug={slug} freeSeats={freeSeats} demo={demo} /> : null}
      {asking ? <MemberRemoveDialog v={v} asking={asking} slug={slug} demo={demo} /> : null}

      {exporting ? (
        <PersonExportDialog slug={slug} member={exporting} exportTo={memberPrivacyActions(exporting, me).exportTo}
          onClose={() => v.setExporting(null)} onDone={(msg) => { v.setExporting(null); v.setPrivacyMsg(msg); }} />
      ) : null}
      {editing ? (
        <MemberEditDialog slug={slug} member={editing} onClose={() => v.setEditing(null)} onDone={() => v.setEditing(null)} />
      ) : null}
      {pseudonymising ? (
        <PseudonymiseDialog slug={slug} member={pseudonymising}
          onClose={() => v.setPseudonymising(null)} onDone={(msg) => { v.setReply({ name: pseudonymising.name }); v.setReplyCopied(false); v.setPseudonymising(null); v.setPrivacyMsg(msg); }} />
      ) : null}

      {askingTotp ? <TotpResetDialog v={v} askingTotp={askingTotp} /> : null}
    </div>
  );
}
