"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RowMenu } from "@/components/ui/elements";
import { useWorkspace } from "@/components/workspace/contexts";
import { seatPresent } from "@/features/overload/away";
import type { DeskRow } from "@/features/overload/bulk";
import { useT } from "@/i18n/client";
import { appointCover } from "@/server/actions/overload";
import { BulkBar } from "./BulkBar";
import styles from "./DeskLoadCard.module.css";

/** What the seat above does for a loaded desk, from the row's "···" menu: add a holder, appoint a cover, pass cases on in bulk. The open form shows under the desk's name. */
export function DeskShare({ row, href, onSaved }: { row: DeskRow; href: (p: string) => string; onSaved: () => void }) {
  const t = useT();
  const router = useRouter();
  const { S, tenant } = useWorkspace();
  const [panel, setPanel] = useState<"cover" | "bulk" | null>(null);
  const [seatId, setSeatId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // A cover is a present seat of another role, named by its label.
  const seats = S.seats.filter((s) => s.roleId !== row.roleId && s.userId !== null && seatPresent(S, s.id, S.day));
  const cases = S.cases.filter((c) => c.assigneeRoleId === row.roleId && (c.status === "open" || c.status === "discussion"));
  const appoint = () => start(async () => {
    const r = await appointCover({ slug: tenant.slug, roleId: row.roleId, seatId });
    if (r.done.length > 0) { setError(null); setPanel(null); setSeatId(""); onSaved(); } else setError(r.error ?? r.refused[0]?.error ?? t("overload.inbox.refused"));
  });
  return (
    <>
      <RowMenu label={t("overload.load.menu", { desk: row.title })} testId="desk-menu" actions={[
        { label: t("overload.load.addHolder"), onSelect: () => router.push(href("/settings/org") + "#role-" + row.roleId) },
        { label: t("overload.load.appointCover"), onSelect: () => setPanel("cover") },
        { label: t("overload.load.passBulk"), onSelect: () => setPanel("bulk") },
      ]} />
      {panel === "cover" && (
        <div className={styles.panel}>
          <span className={styles.actions}>
            <select className={styles.select} value={seatId} onChange={(e) => setSeatId(e.target.value)} aria-label={t("overload.load.coverSeat")} data-testid="desk-cover-seat">
              <option value="">{t("overload.load.coverSeat")}</option>
              {seats.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <button type="button" className={styles.button} disabled={pending || seatId === ""} onClick={appoint} data-testid="desk-cover-save">{t("overload.load.appointCover")}</button>
          </span>
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
      )}
      {panel === "bulk" && <div className={styles.panel}><BulkBar cases={cases} forDesk={row.roleId} choose /></div>}
    </>
  );
}
