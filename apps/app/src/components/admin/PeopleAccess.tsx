"use client";
// The People card of /admin People: pick people in the dropdown, see them below, act on all of them at
// once. Only the chosen people are listed, so the card stays small in a company of any size.
import { useMemo, useState, useTransition } from "react";
import { issueLoginCodesAction, setStackAdminAction, type CompanyRow } from "@/server/actions/admin";
import { adminResetTotpAction } from "@/server/actions/settings/totp-reset";
import { actionTargets, pageOf, peopleGroups, someNames, type PersonAction } from "@/features/admin/list";
import { ConfirmDialog, DataTable } from "@/components/ui/elements";
import type { MessageKey } from "@/i18n";
import { useFormat, useT } from "@/i18n/client";
import { IssuedCodes, type IssuedCode } from "./IssuedCodes";
import { PeoplePicker } from "./PeoplePicker";
import { peopleColumns, type Person } from "./peopleColumns";
import c from "@/app/admin/people/console.module.css";
import s from "./lists.module.css";

const PAGE = 8;
const NAMES_IN_DIALOG = 5;

const ACTIONS: readonly { key: PersonAction; label: MessageKey; title: MessageKey; text: MessageKey; done: MessageKey; danger?: boolean }[] = [
  { key: "code", label: "adminConsole.actionCode", title: "adminConsole.askCodeTitle", text: "adminConsole.askCodeText", done: "adminConsole.doneCode" },
  { key: "grant", label: "adminConsole.actionGrant", title: "adminConsole.askGrantTitle", text: "adminConsole.askGrantText", done: "adminConsole.doneGrant" },
  { key: "revoke", label: "adminConsole.actionRevoke", title: "adminConsole.askRevokeTitle", text: "adminConsole.askRevokeText", done: "adminConsole.doneRevoke", danger: true },
  { key: "reset", label: "adminConsole.actionReset", title: "adminConsole.askResetTitle", text: "adminConsole.askResetText", done: "adminConsole.doneReset", danger: true },
];

export function PeopleAccess({ company }: { company: CompanyRow }) {
  const t = useT();
  const f = useFormat();
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [page, setPage] = useState(0);
  const [asking, setAsking] = useState<PersonAction | null>(null);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [codes, setCodes] = useState<IssuedCode[]>([]);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const selected = useMemo(() => {
    const ids = new Set(picked);
    return company.persons.filter((p) => ids.has(p.id));
  }, [company.persons, picked]);
  const targets = actionTargets(selected);
  const groups = peopleGroups(company);
  const view = pageOf(selected, page, PAGE);
  const action = ACTIONS.find((a) => a.key === asking);

  const pick = (ids: readonly string[]) => { setPicked(ids); setPage(0); setNote(null); };

  const run = (a: (typeof ACTIONS)[number]) => {
    setAsking(null);
    setNote(null);
    const form = new FormData();
    form.set("slug", company.slug);
    for (const p of targets[a.key]) form.append("userId", p.id);
    if (a.key === "grant") form.set("stackAdmin", "on");
    start(async () => {
      try {
        const result =
          a.key === "code" ? await issueLoginCodesAction({}, form)
          : a.key === "reset" ? await adminResetTotpAction({}, form)
          : await setStackAdminAction({}, form);
        if (result.error) { setNote({ text: result.error, error: true }); return; }
        if ("codes" in result && result.codes) { setCodes(result.codes); setCopied(false); }
        setNote({ text: t(a.done) });
      } catch {
        setNote({ text: t("adminConsole.actionFailed"), error: true });
      }
    });
  };

  const copyCodes = async () => {
    await navigator.clipboard.writeText(codes.map((x) => `${x.name}\t${x.code}`).join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const columns = peopleColumns(t, f, (id) => setPicked(picked.filter((x) => x !== id)));

  const dialogLines = (people: readonly Person[]) => {
    const { names, more } = someNames(people.map((p) => p.name), NAMES_IN_DIALOG);
    return more ? [...names, t("adminConsole.askMore", { n: more })] : names;
  };

  return (
    <>
      {codes.length ? <IssuedCodes codes={codes} copied={copied} onCopy={copyCodes} onDone={() => setCodes([])} /> : null}

      <PeoplePicker people={company.persons} selected={picked} onChange={pick} />

      {groups.locked.length || groups.admins.length ? (
        <div className={s.groups}>
          {groups.locked.length ? (
            <button type="button" className={s.group} data-testid="console-group-locked" onClick={() => pick(groups.locked.map((p) => p.id))}>
              {t("adminConsole.groupLocked", { n: groups.locked.length })}
            </button>
          ) : null}
          {groups.admins.length ? (
            <button type="button" className={s.group} data-testid="console-group-admins" onClick={() => pick(groups.admins.map((p) => p.id))}>
              {t("adminConsole.groupAdmins", { n: groups.admins.length })}
            </button>
          ) : null}
        </div>
      ) : null}

      {note ? <p className={c.note} data-tone={note.error ? "error" : "ok"} role={note.error ? "alert" : "status"}>{note.text}</p> : null}

      {selected.length ? (
        <>
          <div className={s.actions} data-testid="console-people-actions">
            {ACTIONS.filter((a) => targets[a.key].length > 0).map((a) => (
              <button key={a.key} type="button" className={a.key === "code" ? c.primary : c.btn} disabled={pending} onClick={() => setAsking(a.key)}>
                {t(a.label, { n: targets[a.key].length })}
              </button>
            ))}
            <button type="button" className={`${s.link} ${s.actionsEnd}`} onClick={() => pick([])}>{t("adminConsole.selectedClear")}</button>
          </div>
          <DataTable
            testId="console-selected-people"
            columns={columns}
            rows={view.rows}
            rowKey={(p) => p.id}
            empty={t("adminConsole.none")}
            paging={view.pages > 1 ? {
              line: t("adminConsole.tablePager", { from: view.from, to: view.to, total: view.total }),
              prevLabel: t("adminConsole.tablePrev"),
              nextLabel: t("adminConsole.tableNext"),
              onPrev: view.page > 0 ? () => setPage(view.page - 1) : undefined,
              onNext: view.page < view.pages - 1 ? () => setPage(view.page + 1) : undefined,
            } : undefined}
          />
        </>
      ) : (
        <p className={c.note}>{t("adminConsole.pickerHint")}</p>
      )}

      {action ? (
        <ConfirmDialog
          title={t(action.title)}
          text={t(action.text, { n: targets[action.key].length, old: targets[action.key].filter((p) => p.codeIssuedAt).length })}
          lines={dialogLines(targets[action.key])}
          confirmLabel={t("adminConsole.askYes")}
          cancelLabel={t("adminConsole.askNo")}
          danger={action.danger}
          onConfirm={() => run(action)}
          onCancel={() => setAsking(null)}
          testId="console-people-dialog"
        />
      ) : null}
    </>
  );
}
