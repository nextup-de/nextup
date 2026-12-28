"use client";
// The idea as it was raised, on the dashboard's idea card (OverviewIdea, without the projects frame): the text, who,
// what it affects, its context, the attachments, then the versions - each section editable by double-click.
import { Fragment } from "react";
import { faceInitials } from "@/lib/utils/format";
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import type { OverviewIdeaProps } from "./OverviewIdea";
import type { IdeaDraft } from "./useIdeaDraft";

type Props = {
  p: OverviewIdeaProps; d: IdeaDraft; editable: string | undefined; affects: string[]; whyOf: (name: string) => string | null; extras: React.ReactNode;
};
/** What every section reads: the draft being written, and the hint of a section a double-click opens. */
type Editing = { d: IdeaDraft; editable: string | undefined };

/** A section a double-click opens; while it is written it says nothing about that. */
function EditableSection({ tone, title, writing, editable, onOpen, children }: {
  tone: string; title: string; writing: boolean; editable: string | undefined; onOpen: () => void; children: React.ReactNode;
}) {
  const hint = writing ? undefined : editable;
  return (
    <div className={s.sec} data-tone={tone} data-editable={hint ? "true" : undefined} title={hint} onDoubleClick={onOpen}>
      <span className={s.dept}>{title}</span>
      {children}
    </div>
  );
}

/** What was raised, in the raiser's words. */
function Description({ text, d, editable }: Editing & { text: string }) {
  const t = useT();
  const { draft, setDraft, editing, open, keys } = d;
  if (!editing("body")) {
    return <p className={s.description} data-editable={editable ? "true" : undefined} title={editable} onDoubleClick={() => open("body")}>{text}</p>;
  }
  return (
    <textarea className={s.textarea} value={draft?.body ?? ""} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={5}
      aria-label={t("team.ideaEditText")} placeholder={t("team.ideaEditText")} autoFocus={!editing("title")} onKeyDown={(e) => keys(e, false)} />
  );
}

type Brief = OverviewIdeaProps["brief"];

/** Who raised it, their team, and who has it next. */
function Who({ author, routing }: Pick<Brief, "author" | "routing">) {
  const t = useT();
  // The role says nothing more when it is the team's name, and a handle gives no role away.
  const role = !author.anonymous && author.role && author.role !== author.dept ? " · " + author.role : "";
  return (
    <div className={s.sec} data-tone="who">
      <span className={s.dept}>{t("team.ideaWho")}</span>
      <div className={s.kv}>
        <span className={s.factLabel}>{t("team.ideaRaisedBy")}</span>
        <span className={s.text}>{author.name}{role}</span>
        {author.dept && <><span className={s.factLabel}>{t("team.ideaTeam")}</span><span className={s.text}><DeptChip name={author.dept} /></span></>}
        {routing.map((r, k) => (
          <Fragment key={r.name + k}>
            <span className={s.factLabel}>{k === 0 ? t("team.ideaResponsible") : t("team.ideaNextInLine")}</span>
            <span className={s.text}>
              <span className={s.person}>
                <span className={s.smallAvatar} data-avatar={avatarTone(r.name)} aria-hidden="true">{faceInitials(r.name)}</span>
                <span>{r.name}{r.role ? " · " + r.role : ""}<span className={s.why}>{r.why}</span></span>
              </span>
            </span>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** The teams and people it affects as chips, while they are being written; Enter adds the one typed. */
function AffectsEditor({ d }: { d: IdeaDraft }) {
  const t = useT();
  const { draft, setDraft, adding, setAdding, editing, keys } = d;
  const chosen = draft?.affects ?? [];
  const remove = (at: number) => setDraft({ ...draft, affects: chosen.filter((_, j) => j !== at) });
  const onKeyDown = (e: React.KeyboardEvent) => {
    const typed = adding.trim();
    if (e.key !== "Enter" || !typed) return keys(e, false);
    e.preventDefault();
    setDraft({ ...draft, affects: [...chosen, typed] });
    setAdding("");
  };
  return (
    <div className={s.editChips}>
      {chosen.map((a, k) => (
        <span key={a + k} className={s.editChip}>{a}
          <button type="button" className={s.editChipX} aria-label={t("team.ideaRemoveAffected", { name: a })} onClick={() => remove(k)}>×</button>
        </span>
      ))}
      <input className={s.editChipInput} value={adding} onChange={(e) => setAdding(e.target.value)} placeholder={t("team.ideaAddAffected")}
        aria-label={t("team.ideaAddAffected")} autoFocus={!editing("title") && !editing("body")} onKeyDown={onKeyDown} />
    </div>
  );
}

/** One row per team or person, with why it is affected where the analysis said so. */
function AffectsList({ affects, teams, whyOf }: { affects: string[]; teams: ReadonlySet<string>; whyOf: Props["whyOf"] }) {
  return (
    <ul className={s.list}>
      {affects.map((a, k) => {
        const why = whyOf(a);
        const who = teams.has(a) ? <DeptChip name={a} /> : <span className={s.person}><PersonFace name={a} size="sm" />{a}</span>;
        return (
          <li key={a + k} className={s.li}>
            <span className={s.liMain}><span className={s.liTitle}>{who}</span>{why && <span className={s.liSub}>{why}</span>}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The context and its facts are one section: the paragraph, then the grouped facts. */
function Context({ context, prompts, d }: Pick<Brief, "context" | "prompts"> & { d: IdeaDraft }) {
  const t = useT();
  const { draft, setDraft, editing, keys } = d;
  const first = !editing("title") && !editing("body") && !editing("affects");
  return (
    <>
      {editing("context") ? (
        <textarea className={s.contextInput} value={draft?.context ?? ""} onChange={(e) => setDraft({ ...draft, context: e.target.value })} rows={3}
          aria-label={t("team.ideaContext")} placeholder={t("team.ideaContext")} autoFocus={first} onKeyDown={(e) => keys(e, false)} />
      ) : context && <p className={s.context}>{context}</p>}
      {prompts.length > 0 && (
        <div className={s.kv}>
          {prompts.map((pr, k) => (
            <Fragment key={pr.label + k}><span className={s.factLabel}>{pr.label}</span>
              {editing("prompts")
                ? <input className={s.editPrompt} value={draft?.prompts?.[pr.label] ?? pr.text} aria-label={pr.label} onKeyDown={(e) => keys(e, false)}
                    onChange={(e) => setDraft({ ...draft, prompts: { ...(draft?.prompts ?? {}), [pr.label]: e.target.value } })} />
                : <span className={s.text}>{pr.text}</span>}
            </Fragment>
          ))}
        </div>
      )}
    </>
  );
}

function Attachments({ files }: Pick<OverviewIdeaProps, "files">) {
  const t = useT();
  return (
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
  );
}

export function IdeaText({ p, d, editable, affects, whyOf, extras }: Props) {
  const t = useT();
  const { brief } = p;
  const { editing, open } = d;
  const teams = new Set(brief.depts.map((dept) => dept.name));
  return (
    <div className={s.ideaBody}>
      <Description text={brief.description} d={d} editable={editable} />
      <Who author={brief.author} routing={brief.routing} />
      <EditableSection tone="affects" title={t("team.ideaAffects")} writing={editing("affects")} editable={editable} onOpen={() => open("affects")}>
        {editing("affects") ? <AffectsEditor d={d} /> : <AffectsList affects={affects} teams={teams} whyOf={whyOf} />}
      </EditableSection>
      <EditableSection tone="context" title={t("team.ideaContext")} writing={editing("context")} editable={editable} onOpen={() => open("context", "prompts")}>
        <Context context={brief.context} prompts={brief.prompts} d={d} />
      </EditableSection>
      <Attachments files={p.files} />
      {extras}
    </div>
  );
}
