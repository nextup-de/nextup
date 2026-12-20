"use client";
import type { CompanyRow } from "@/server/actions/admin";
import { PersonFace, type Column } from "@/components/ui/elements";
import type { T } from "@/i18n";
import type { useFormat } from "@/i18n/client";
import c from "@/app/admin/people/console.module.css";
import s from "./lists.module.css";

export type Person = CompanyRow["persons"][number];

/** The columns of the chosen people: who, how they sign in, console and second factor, and the × that takes one out. */
export function peopleColumns(t: T, f: ReturnType<typeof useFormat>, unpick: (id: string) => void): Column<Person>[] {
  return [
    {
      key: "person",
      header: t("adminConsole.colPerson"),
      width: "minmax(0, 1.8fr)",
      render: (p) => (
        <div className={c.who}>
          <PersonFace name={p.name} />
          <span className={c.whoText}>
            <span className={c.strong}>{p.name}{p.active ? null : <span className={s.tag}>{t("adminConsole.pickerInactive")}</span>}</span>
            <span className={c.sub}>{p.role} · {p.email}</span>
          </span>
        </div>
      ),
    },
    {
      key: "signin",
      header: t("adminConsole.colSignIn"),
      width: "minmax(0, 1fr)",
      render: (p) => (
        <>
          <span>{p.codeIssuedAt ? t("adminConsole.codeSince", { date: f.date(p.codeIssuedAt, "day") }) : t("adminConsole.codeNone")}</span>
          {p.microsoft ? <span className={c.sub}>{t("adminConsole.microsoftLinked")}</span> : null}
        </>
      ),
    },
    { key: "console", header: t("adminConsole.colStackAdmin"), width: "minmax(0, 0.7fr)", render: (p) => t(p.isStackAdmin ? "adminConsole.consoleOn" : "adminConsole.consoleOff") },
    { key: "factor", header: t("adminConsole.colSecondFactor"), width: "minmax(0, 0.7fr)", render: (p) => (p.hasTotp ? t("adminConsole.factorOn") : t("adminConsole.none")) },
    {
      key: "remove",
      header: "",
      width: "36px",
      render: (p) => (
        <button type="button" className={s.unpick} aria-label={t("adminConsole.selectedRemove", { name: p.name })} onClick={() => unpick(p.id)}>×</button>
      ),
    },
  ];
}
