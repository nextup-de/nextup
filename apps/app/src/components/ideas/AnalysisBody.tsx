"use client";
// What the analysis sheet over the raise chat shows (AnalysisSheet, RaiseSheets.tsx). Props in.
import Link from "next/link";
import { useState } from "react";
import { Solid } from "./raiseIcons";
import { PersonButton } from "./RaisePerson";
import { DialGauge } from "./DialGauge";
import type { AnalysisData } from "./RaiseSheets";
import { useT } from "@/i18n/client";
import s from "./Raise.module.css";
import { avatarTone } from "@/lib/avatar";

// The five dials (each opens to its reasoning) and what the AI found, in the analysis sheet.
export function AnalysisBody({ dials, company, summary, advice, pattern, cats, similar, reviewers, sources, byAi }: AnalysisData) {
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
            <DialGauge key={x.key} x={x} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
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
