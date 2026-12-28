"use client";
// The idea card's head on the dashboard (OverviewIdea): when and by whom it was raised, the title, the five steps, whose
// desk it is on and how much of the promise is used - or what came back to the raiser - and the steps before the yes.
import { faceInitials } from "@/lib/utils/format";
import { useT } from "@/i18n/client";
import { IdeaTitle, type IdeaEditor } from "@/components/cases/idea-edit/IdeaPage";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import type { OverviewIdeaProps } from "./OverviewIdea";
import type { IdeaDraft } from "./useIdeaDraft";

export function IdeaHead({ p, ed, d, editable }: { p: OverviewIdeaProps; ed: IdeaEditor; d: IdeaDraft; editable: string | undefined }) {
  const t = useT();
  const { draft, setDraft, editing, open, keys } = d;
  const phone = p.variant === "phone";
  const desk = p.desk;
  return (
    <div className={s.headCard}>
      {!p.inProject && <><div className={s.headTools}>
        <span className={s.raised}>{t("team.ideaRaised", { raised: p.raised, dept: p.dept })}</span>
        {!phone && p.onClose && (
          <button type="button" className={s.backRound} onClick={p.onClose} title={t("team.ideaCloseOverview")} aria-label={t("team.ideaBackOverview")}>
            <svg className={s.svg} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )}
      </div>
      {p.page ? <IdeaTitle ed={ed} className={s.headTitle} /> : editing("title") ? (
        <input className={s.titleInput} value={draft?.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label={t("team.ideaEditTitle")} maxLength={200} autoFocus onKeyDown={(e) => keys(e, true)} />
      ) : (
        <h1 className={s.headTitle} data-editable={editable ? "true" : undefined} title={editable} onDoubleClick={() => open("title")}>{p.title}</h1>
      )}</>}
      <div className={s.stepTrack}>
        {p.steps.map((st, i) => (
          <div key={st.label} className={s.trackStep}>
            <div className={s.trackBar} data-tone={st.tone} style={{ animationDelay: i * 90 + "ms" }} />
            <div className={s.trackWords}>
              <span className={s.trackLabel} data-tone={st.tone}>{st.label}</span>
              <span className={s.sub}>{st.sub}</span>
            </div>
          </div>
        ))}
      </div>
      {p.status}
      {!p.status && !p.deskBelow && <div className={s.deskLine}>
        <span className={s.dept}>{t("team.ideaOnDeskOf")}</span>
        <span className={s.deskProfile}>
          <span className={s.smallAvatar} data-avatar={avatarTone(desk.role ?? "")}>{faceInitials(desk.role ?? "?")}</span>
          {desk.role ?? t("overview.deskNone")}
          <span className={s.deskRole}>
            {desk.names.join(", ")}{desk.more > 0 ? " " + t("overview.deskMore", { count: desk.more }) : ""}
            {desk.role !== null && desk.names.length === 0 ? t("overview.deskVacant") : ""}
            {desk.escalation ? <span className={s.deskEsc}>{t("overview.deskMoved", { role: desk.escalation })}</span> : null}
          </span>
        </span>
        <span className={s.label} />
        <span className={s.waitText} data-tone={p.wait.tone}>
          <span className={s.waitTrack}><span className={s.waitFill} style={{ width: p.wait.pct + "%" }} /></span>
          {p.wait.text}
        </span>
      </div>}
      {p.below}
    </div>
  );
}
