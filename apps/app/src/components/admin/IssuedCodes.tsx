"use client";
import type { LoginCodeState } from "@/server/actions/admin";
import { useT } from "@/i18n/client";
import c from "@/app/admin/people/console.module.css";
import s from "./lists.module.css";

export type IssuedCode = NonNullable<LoginCodeState["codes"]>[number];

/** The login codes just issued, to hand out once: copy them all, or done. */
export function IssuedCodes({ codes, copied, onCopy, onDone }: { codes: IssuedCode[]; copied: boolean; onCopy: () => void; onDone: () => void }) {
  const t = useT();
  return (
    <div className={c.codeBox} data-testid="console-issued-codes">
      <strong>{t("adminConsole.codesTitle", { n: codes.length })}</strong>
      <p className={c.note}>{t("adminConsole.codesGive")}</p>
      <dl className={s.codes}>
        {codes.map((x) => (
          <div key={x.id} className={s.codeRow}>
            <dt>{x.name}</dt>
            <dd>{x.code}</dd>
          </div>
        ))}
      </dl>
      <div className={s.codesFoot}>
        <button type="button" className={c.btn} onClick={onCopy}>{copied ? t("adminConsole.codesCopied") : t("adminConsole.codesCopy")}</button>
        <button type="button" className={c.btn} onClick={onDone}>{t("adminConsole.codesDone")}</button>
      </div>
    </div>
  );
}
