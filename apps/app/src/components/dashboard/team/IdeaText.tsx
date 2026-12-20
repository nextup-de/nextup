"use client";
// The idea as it was raised, on the dashboard's idea card (OverviewIdea, without the projects frame): the text, who,
// what it affects, its context, the attachments, then the versions - each section editable by double-click.
import { Fragment } from "react";
import { initialsOf } from "@/components/dashboard/leader/IdeaParts";
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import type { OverviewIdeaProps } from "./OverviewIdea";
import type { IdeaDraft } from "./useIdeaDraft";

type Props = { p: OverviewIdeaProps; d: IdeaDraft; editable: string | undefined; affects: string[]; whyOf: (name: string) => string | null; extras: React.ReactNode };

export function IdeaText({ p, d, editable, affects, whyOf, extras }: Props) {
  const t = useT();
  const { brief } = p;
  const { draft, setDraft, adding, setAdding, editing, open, keys } = d;
  const files = p.files;
  const deptNames = new Set(brief.depts.map((d) => d.name));
  return (
    <div className={s.div36}>
      {editing("body") ? (
        <textarea className={s.textarea} value={draft?.body ?? ""} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={5} aria-label={t("team.ideaEditText")} placeholder={t("team.ideaEditText")} autoFocus={!editing("title")}
          onKeyDown={(e) => keys(e, false)} />
      ) : <p className={s.description} data-editable={editable ? "true" : undefined} title={editable} onDoubleClick={() => open("body")}>{brief.description}</p>}
      <div className={s.sec} data-tone="who">
        <span className={s.dept}>{t("team.ideaWho")}</span>
        <div className={s.kv}>
          <span className={s.label4}>{t("team.ideaRaisedBy")}</span>
          <span className={s.text}>{brief.author.name}{!brief.author.anonymous && brief.author.role && brief.author.role !== brief.author.dept ? " · " + brief.author.role : ""}</span>
          {brief.author.dept && <><span className={s.label4}>{t("team.ideaTeam")}</span><span className={s.text}><DeptChip name={brief.author.dept} /></span></>}
          {brief.routing.map((r, k) => (
            <Fragment key={r.name + k}>
              <span className={s.label4}>{k === 0 ? t("team.ideaResponsible") : t("team.ideaNextInLine")}</span>
              <span className={s.text}>
                <span className={s.person}>
                  <span className={s.initials2} data-avatar={avatarTone(r.name)} aria-hidden="true">{initialsOf(r.name)}</span>
                  <span>{r.name}{r.role ? " · " + r.role : ""}<span className={s.why}>{r.why}</span></span>
                </span>
              </span>
            </Fragment>
          ))}
        </div>
      </div>
      <div className={s.sec} data-tone="affects" data-editable={editable && !editing("affects") ? "true" : undefined} title={editing("affects") ? undefined : editable} onDoubleClick={() => open("affects")}>
        <span className={s.dept}>{t("team.ideaAffects")}</span>
        {editing("affects") ? (
          <div className={s.editChips}>
            {(draft?.affects ?? []).map((a, k) => (
              <span key={a + k} className={s.editChip}>{a}
                <button type="button" className={s.editChipX} aria-label={t("team.ideaRemoveAffected", { name: a })} onClick={() => setDraft({ ...draft, affects: (draft?.affects ?? []).filter((_, j) => j !== k) })}>×</button>
              </span>
            ))}
            <input className={s.editChipInput} value={adding} onChange={(e) => setAdding(e.target.value)} placeholder={t("team.ideaAddAffected")} aria-label={t("team.ideaAddAffected")} autoFocus={!editing("title") && !editing("body")}
              onKeyDown={(e) => {
                if (e.key === "Enter" && adding.trim()) { e.preventDefault(); setDraft({ ...draft, affects: [...(draft?.affects ?? []), adding.trim()] }); setAdding(""); return; }
                keys(e, false);
              }} />
          </div>
        ) : (
        /* One row per team or person, with why it is affected where the analysis said so. */
        <ul className={s.list}>
          {affects.map((a, k) => (
            <li key={a + k} className={s.li}>
              <span className={s.liMain}><span className={s.liTitle}>{deptNames.has(a) ? <DeptChip name={a} /> : <span className={s.person}><PersonFace name={a} size="sm" />{a}</span>}</span>{whyOf(a) && <span className={s.liSub}>{whyOf(a)}</span>}</span>
            </li>
          ))}
        </ul>
        )}
      </div>
      {/* The context and its facts are one section: the paragraph, then the grouped facts. */}
      <div className={s.sec} data-tone="context" data-editable={editable && !editing("context") ? "true" : undefined} title={editing("context") ? undefined : editable} onDoubleClick={() => open("context", "prompts")}>
        <span className={s.dept}>{t("team.ideaContext")}</span>
        {editing("context") ? (
          <textarea className={s.textarea2} value={draft?.context ?? ""} onChange={(e) => setDraft({ ...draft, context: e.target.value })} rows={3} aria-label={t("team.ideaContext")} placeholder={t("team.ideaContext")}
            autoFocus={!editing("title") && !editing("body") && !editing("affects")} onKeyDown={(e) => keys(e, false)} />
        ) : brief.context && <p className={s.context}>{brief.context}</p>}
        {brief.prompts.length > 0 && (
          <div className={s.kv}>
            {brief.prompts.map((pr, k) => (
              <Fragment key={pr.label + k}><span className={s.label4}>{pr.label}</span>
                {editing("prompts")
                  ? <input className={s.editPrompt} value={draft?.prompts?.[pr.label] ?? pr.text} aria-label={pr.label} onKeyDown={(e) => keys(e, false)}
                      onChange={(e) => setDraft({ ...draft, prompts: { ...(draft?.prompts ?? {}), [pr.label]: e.target.value } })} />
                  : <span className={s.text}>{pr.text}</span>}
              </Fragment>
            ))}
          </div>
        )}
      </div>
      <div className={s.sec}>
        <span className={s.dept}>{t("team.ideaAttachments")}</span>
        {files.length === 0 && <span className={s.noAttachments}>{t("team.ideaNoAttachments")}</span>}
        {files.length > 0 && (
          <ul className={s.list}>
            {files.map((fl, k) => (
              <li key={fl.name + k} className={s.li} title={fl.name}>
                <span className={s.liExt} data-ext={fl.ext}>{fl.ext}</span>
                <span className={s.liMain}><span className={s.liTitle}>{fl.name}</span></span>
                <span className={s.liEnd}>{fl.meta}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {extras}
    </div>
  );
}
