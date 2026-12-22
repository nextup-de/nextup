"use client";
// The seats of a role in its drawer: link each seat to a member or remove it, and add a seat.
import { useT } from "@/i18n/client";
import { addSeatAction, linkSeatAction, removeSeatAction } from "@/server/actions/settings/org";
import { formTrimmed } from "@/lib/utils/form";
import { PersonFace } from "@/components/ui/elements";
import type { MemberOption } from "../../features/settings/types";
import { orNull } from "./orgLabels";
import type { OrgEditorState } from "./useOrgEditor";
import s from "./settings.module.css";
import o from "./OrgEditor.module.css";

type Props = { v: OrgEditorState; roleId: string; slug: string; members: MemberOption[]; demo?: boolean };

export function OrgSeatEditor({ v, roleId, slug, members, demo }: Props) {
  const t = useT();
  const { seatsOf, memberName, pending, run } = v;
  return (
    <div className={s.field}>
      <span className={s.label}>{t("settingsOrg.seats")}</span>
      <ul className={o.seatList}>
        {seatsOf(roleId).map((h) => (
          <li key={h.id} className={o.seatRow} data-testid={`settings-org-seat-${h.id}`}>
            {h.userId ? <PersonFace name={memberName(h.userId) ?? h.name} size="sm" /> : <span className={s.vacant}>{t("settingsOrg.vacant")}</span>}
            <span className={o.seatName}>{h.userId ? memberName(h.userId) ?? h.name : h.name}</span>
            <select className={`${s.input} ${o.seatSelect}`} aria-label={t("settingsOrg.seatMember")} value={h.userId ?? ""} disabled={pending || demo}
              data-testid="settings-org-seat-link" onChange={(e) => run(() => linkSeatAction(slug, h.id, orNull(e.target.value)))}>
              <option value="">{t("settingsOrg.linkMember")}</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <button type="button" className={s.chipX} aria-label={t("settingsOrg.remove")} disabled={pending || demo} onClick={() => run(() => removeSeatAction(slug, h.id))}>×</button>
          </li>
        ))}
      </ul>
      <div className={o.seatAdd}>
        <input className={s.input} name="seatName" placeholder={t("settingsOrg.seatName")} aria-label={t("settingsOrg.seatName")} data-testid="settings-org-seat-name" />
        <select className={s.input} name="seatUser" aria-label={t("settingsOrg.seatMember")} data-testid="settings-org-seat-member">
          <option value="">{t("settingsOrg.seatNoMember")}</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button type="button" className={s.soft} disabled={pending || demo} data-testid="settings-org-seat-add"
          onClick={(e) => {
            const form = e.currentTarget.form;
            if (!form) return;
            const f = new FormData(form);
            const userId = orNull(formTrimmed(f, "seatUser"));
            const name = formTrimmed(f, "seatName") || members.find((m) => m.id === userId)?.name || "";
            run(() => addSeatAction(slug, roleId, name, userId), () => {
              const input = form.elements.namedItem("seatName");
              if (input instanceof HTMLInputElement) input.value = "";
            });
          }}>{t("settingsOrg.addSeat")}</button>
      </div>
    </div>
  );
}
