"use client";
// The dialog with one person's seats: unlink a seat, or link a vacant one.
import { shortName } from "@/features/settings/routing-view";
import { useT } from "@/i18n/client";
import type { MemberRow, SeatLabel } from "@/server/actions/members";
import { MemberIds } from "./MemberIds";
import type { MembersState } from "./useMembersView";
import s from "./settings.module.css";

type Props = { v: MembersState; person: MemberRow; slug: string; freeSeats: SeatLabel[]; demo?: boolean };

export function MemberSeatsDialog({ v, person: seatsShown, slug, freeSeats, demo }: Props) {
  const t = useT();
  const { seatAction, seating, setSeatsFor } = v;
  return (
    <div className={s.scrim} onClick={() => setSeatsFor(null)}>
      <div className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="seats-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="seats-title" className={s.cardTitle}>{t("settings.seatsOf", { name: shortName(seatsShown.name) })}</h2>
        <ul className={s.lines}>
          {seatsShown.seats.map((seat) => (
            <li key={seat.id} className={s.line}>
              {seat.label}
              <form action={seatAction}>
                <MemberIds slug={slug} id={seatsShown.id} />
                <input type="hidden" name="seatId" value={seat.id} />
                <input type="hidden" name="intent" value="unlink" />
                <button className={s.lineAction} type="submit" disabled={seating || demo} aria-label={t("settings.unlinkSeat", { seat: seat.label })}>{t("settings.unlink")}</button>
              </form>
            </li>
          ))}
        </ul>
        {seatsShown.seats.length === 0 ? <p className={s.empty}>{t("settings.noSeats")}</p> : null}
        {freeSeats.length > 0 ? (
          <form action={seatAction} className={s.field}>
            <MemberIds slug={slug} id={seatsShown.id} />
            <span className={s.label}>{t("settings.linkVacant")}</span>
            <select className={s.input} name="seatId" defaultValue="" aria-label={t("settings.linkSeatOf", { name: seatsShown.name })}
              disabled={seating || demo} onChange={(e) => { if (e.currentTarget.value) e.currentTarget.form?.requestSubmit(); }}>
              <option value="">{t("settings.linkSeat")}</option>
              {freeSeats.map((seat) => <option key={seat.id} value={seat.id}>{seat.label}</option>)}
            </select>
          </form>
        ) : null}
        <div className={s.dialogButtons}>
          <button type="button" className={s.soft} onClick={() => setSeatsFor(null)}>{t("settings.close")}</button>
        </div>
      </div>
    </div>
  );
}
