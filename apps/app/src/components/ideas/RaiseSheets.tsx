"use client";
// The two sheets that open over the chat: the idea itself (edited in place, the same card as the publish
// preview's) and the AI analysis - five dials with their reasoning, what was found, similar ideas, reviewers
// and sources. The dials also stand on top of the chat, folded (ScoreStrip, RaiseChat.tsx). Props in.
import Link from "next/link";
import { useState } from "react";
import type { CompanyFact } from "@/features/ideas/company-read";
import type { Advice, Dial, DialKey } from "@/features/ideas/raise";
import { Icon, Solid } from "./raiseIcons";
import { PersonButton } from "./RaisePerson";
import { IdeaCard, type IdeaCardProps, type Look } from "./IdeaCard";
import { useT } from "@/i18n/client";
import s from "./Raise.module.css";
import pv from "./PublishPreview.module.css";
import { avatarTone } from "@/lib/avatar";

export type Similar = { title: string; status: string; where: string; by?: string; href: string | null }; // by: who raised it
export type Reviewer = { initials: string; name: string; role: string; why: string };
export type Source = { name: string; where: string; ext: "IDEA" | "DATA" | "DOC" };

function Sheet({ closeLabel, onClose, an, children }: { closeLabel: string; onClose: () => void; an?: boolean; children: React.ReactNode }) {
  return (
    <div className={s.sheet}>
      <div className={s.sheetCol}>
        <div className={s.closeRow}>
          <button type="button" className={s.close} onClick={onClose} title={closeLabel} aria-label={closeLabel}><Icon name="x" size={13.5} stroke="var(--nh-brand-ink)" width={2.4} /></button>
        </div>
        {an === undefined ? children : <div className={s.paper} data-an={an}>{children}</div>}
      </div>
    </div>
  );
}

// The idea, laid out and edited as in the last look before publishing (IdeaCard.tsx). The card keeps
// its own copy while open - a line just added has no text yet, so it is not in the idea - and hands
// every change on; the page opens it afresh (a new `key`) per draft.
export function IdeaSheet({ initial, card, locked, onChange, onTitle, onClose }: {
  initial: Look; locked: boolean;
  card: Omit<IdeaCardProps, "look" | "onLook" | "onTitleDone" | "locked">;
  onChange: (l: Look) => void;
  onTitle: (title: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [look, setLook] = useState(initial);
  return (
    <Sheet closeLabel={t("ideas.sheetCloseIdea")} onClose={onClose}>
      {locked && (
        <div className={pv.sheetHead}>
          <span className={pv.kicker}>{t("ideas.sheetPublishedKicker")}</span>
        </div>
      )}
      <IdeaCard {...card} locked={locked} look={look} onLook={(l) => { setLook(l); if (l.title === look.title) onChange(l); }} onTitleDone={() => onTitle(look.title)} />
      {!locked && <span className={pv.sheetHint}>{t("ideas.sheetHint")}</span>}
    </Sheet>
  );
}

// What the analysis shows in its own sheet; its dials also stand on top of the chat (ScoreStrip).
export type AnalysisData = {
  dials: Dial[]; company: Record<DialKey, CompanyFact[]>; // what was looked up across the company, per dial
  summary: string; advice: Advice; pattern: string; cats: string[];
  similar: Similar[]; reviewers: Reviewer[]; sources: Source[];
  byAi: boolean; // false: no model answered, this is the keyword benchmark, and the page says so
};

export function AnalysisSheet({ ready, onClose, ...a }: AnalysisData & { ready: boolean; onClose: () => void }) {
  const t = useT();
  if (!ready) {
    return (
      <Sheet closeLabel={t("ideas.sheetCloseAnalysis")} onClose={onClose}>
        <div className={s.anEmpty}>
          <h2 className={`${s.anEmptyTitle} ${s.heading}`}>{t("ideas.sheetNoAnalysis")}</h2>
          <p className={s.anEmptyText}>{t("ideas.sheetNoAnalysisText")}</p>
          <button type="button" className={s.blackPill} onClick={onClose}>{t("ideas.sheetStartGrilling")}</button>
        </div>
      </Sheet>
    );
  }
  return <Sheet closeLabel={t("ideas.sheetCloseAnalysis")} onClose={onClose} an><Analysis {...a} /></Sheet>;
}

// One dial: the ring, its number and the button that opens its reasoning. `quiet` (the chat's strip): a dial
// with nothing on it shows no number and does not open (DESIGN_RULES §2).
function Gauge({ x, open, quiet = false, onToggle }: { x: Dial; open: boolean; quiet?: boolean; onToggle: () => void }) {
  const t = useT();
  const shown = !quiet || (x.scored && x.value > 0);
  return (
    <div className={s.dial} data-open={open}>
      <span className={s.dialLabel}>{x.label}</span>
      <div className={s.gauge}>
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <circle cx="36" cy="36" r="30" fill="none" stroke="var(--nh-progress-open)" strokeWidth="10" strokeLinecap="round" strokeDasharray="141.4 188.5" />
          <circle className={s.arc} cx="36" cy="36" r="30" fill="none" stroke="var(--nh-brand)" strokeWidth="10" strokeLinecap="round" strokeDasharray={(141.4 * x.value / 100).toFixed(1) + " 188.5"} />
        </svg>
        {shown && <div className={s.gaugeText}><span className={s.gaugeVal} data-long={x.scored && x.value >= 100}>{x.scored ? x.value : "–"}</span><span className={s.gaugeOf}>/ 100</span></div>}
        {shown && (
          <button type="button" className={s.dialBtn} aria-expanded={open} title={t("ideas.sheetShowReasoning")} aria-label={t("ideas.sheetShowReasoningFor", { label: x.label })} onClick={onToggle}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="var(--nh-on-brand)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
      </div>
    </div>
  );
}

// The chat's five dials, pinned above the conversation and kept current: closed, they are only the rings. An open
// one says its one point, what it is based on, and leads to the full analysis. A reading the rules made says so.
export function ScoreStrip({ dials, company, sources, byAi, onAnalysis }: Pick<AnalysisData, "dials" | "company" | "sources" | "byAi"> & { onAnalysis: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<DialKey | null>(null);
  const d = dials.find((x) => x.key === open && x.scored && x.value > 0) ?? null;
  const looked = d ? [...new Set(company[d.key].map((f) => f.source))] : [];
  const based = looked.length ? looked : sources.slice(0, 3).map((x) => x.name);
  return (
    <div className={s.scores} role="group" aria-label={t("ideas.chatScores")}>
      <div className={s.dialsBox}>
        <div className={s.dials}>
          {dials.map((x) => <Gauge key={x.key} x={x} quiet open={d?.key === x.key} onToggle={() => setOpen(d?.key === x.key ? null : x.key)} />)}
        </div>
      </div>
      {!byAi && <span className={s.scoresRules}>{t("ideas.sheetRulesFound")}</span>}
      {d && (
        <div className={s.point}>
          <p className={s.pointText}>{d.note}</p>
          <div className={s.pointFoot}>
            {based.length > 0 && <span className={s.pointKey}>{t("ideas.sheetBasedOn")}</span>}
            {based.map((b) => <span key={b} className={s.cat}>{b}</span>)}
            <button type="button" className={s.pointMore} onClick={onAnalysis}>{t("ideas.sheetFullAnalysis")}<Icon name="right" size={9.75} width={2.6} /></button>
          </div>
        </div>
      )}
    </div>
  );
}

// The five dials (each opens to its reasoning) and what the AI found, in the analysis sheet.
export function Analysis({ dials, company, summary, advice, pattern, cats, similar, reviewers, sources, byAi }: AnalysisData) {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  const d = open === null ? null : dials[open];
  const sourceList = (
    <div className={s.sources}>
      {sources.map((src, i) => (
        <span key={src.name} className={s.source}>
          <span className={s.srcTag} data-ext={src.ext}>{src.ext}</span>
          <span className={s.srcText}><span className={s.srcName}><span className={s.srcN}>{i + 1}</span>{src.name}</span><span className={s.srcWhere}>{src.where}</span></span>
        </span>
      ))}
    </div>
  );
  return (
    <>
      <div className={s.dialsBox}>
        <div className={s.dials}>
          {dials.map((x, i) => (
            <Gauge key={x.key} x={x} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
          ))}
        </div>
      </div>

      {d ? (
        <div className={s.reason}>
          <div className={s.sec}><span className={s.secLabel}>{d.label}</span><p className={s.big}>{d.note}</p></div>
          {company[d.key].length > 0 && (
            <div className={s.sec} data-rule="true" data-gap="7">
              <span className={s.secLabel}>{t("ideas.sheetCheckedAcross")}</span>
              <ul className={s.facts}>
                {company[d.key].map((f) => <li key={f.text} className={s.fact}><span className={s.factSrc}>{f.source}</span><span className={s.factText}>{f.text}</span></li>)}
              </ul>
            </div>
          )}
          <div className={s.sec} data-rule="true"><span className={s.secLabel}>{t("ideas.sheetBasedOn")}</span><p className={s.small}>{d.basis}</p></div>
          <div className={s.sec} data-rule="true" data-gap="6"><span className={s.secLabel}>{t("ideas.sheetSources")}</span>{sourceList}</div>
        </div>
      ) : (
        <>
          <div className={s.found}><Solid name="sparkle" size={12} fill="var(--nh-brand)" /><span className={s.foundLabel}>{t(byAi ? "ideas.sheetAiFound" : "ideas.sheetRulesFound")}</span></div>
          <div className={s.sec} data-gap="6"><p className={s.big}>{summary}</p></div>
          <div className={s.advice}>
            <span className={s.adviceKey}>{t("ideas.sheetAdvice")}</span><span className={s.adviceVal} data-strong="true">{advice.name}</span>
            <span className={s.adviceKey}>{t("ideas.sheetWhy")}</span><span className={s.adviceVal}>{advice.why}</span>
          </div>
          <div className={s.sec} data-rule="true"><span className={s.secLabel}>{t("ideas.sheetPattern")}</span><p className={s.small}>{pattern}</p></div>
          <div className={s.sec} data-rule="true" data-gap="6">
            <span className={s.secLabel}>{t("ideas.sheetCategorised")}</span>
            <div className={s.cats}>{cats.map((c) => <span key={c} className={s.cat}>{c}</span>)}</div>
          </div>
          <div className={s.sec} data-rule="true" data-gap="7">
            <span className={s.secLabel}>{t("ideas.sheetSimilar")}</span>
            {similar.map((m) => {
              const top = <div className={s.simTop}><span className={s.simTitle}>{m.title}</span><span className={s.simStatus}>{m.status}</span></div>;
              return (
                <div key={m.title} className={s.sec}>
                  {m.href ? <Link href={m.href} className={s.simLink}>{top}</Link> : top}
                  <span className={s.simWhere}>{m.where}{m.by && <> <PersonButton name={m.by} className={s.inlineName}>{m.by}</PersonButton></>}</span>
                </div>
              );
            })}
          </div>
          <div className={s.sec} data-rule="true" data-gap="7">
            <span className={s.secLabel}>{t("ideas.sheetReviewers")}</span>
            {reviewers.map((r) => (
              <div key={r.name} className={s.sec}>
                <div className={s.who}><PersonButton name={r.name} className={s.whoPill}><span className={s.whoAv} data-avatar={avatarTone(r.name)}>{r.initials}</span>{r.name}</PersonButton><span className={s.whoRole}>{r.role}</span></div>
                <p className={s.small}>{r.why}</p>
              </div>
            ))}
          </div>
          <div className={s.sec} data-rule="true" data-gap="6">
            <div className={s.secHead}><span className={s.secLabel}>{t("ideas.sheetSources")}</span><span className={s.secCount}>{sources.length}</span></div>
            {sourceList}
          </div>
          {byAi && <span className={s.disclaimer}>{t("ideas.sheetDisclaimer")}</span>}
        </>
      )}
    </>
  );
}
