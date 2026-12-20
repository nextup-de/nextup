"use client";
// The raise chat's progress rail on the right (RaiseChat.tsx). Props in, JSX out.
import { Fragment, useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import type { Topic } from "@/features/ideas/raise";
import { Icon } from "./raiseIcons";
import { ChatOpenCount } from "./ChatOpenCount";
import { repeatsAsk } from "./raisePage";
import s from "./Raise.module.css";

const STATUS = { open: "ideas.chatStatusOpen", active: "ideas.chatStatusActive", clear: "ideas.chatStatusClear", unknown: "ideas.chatStatusUnknown" } as const;

// The unclear topics, one segment each, worked down from the top. A segment opens to its question and
// "Ask this now"; the name shows on hover.
export function ChatRail({ gaps, onAsk }: { gaps: Topic[]; onAsk: (g: Topic) => void }) {
  const t = useT();
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!(e.target instanceof Element && e.target.closest("[data-rail-seg]"))) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("click", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const n = gaps.length, active = gaps.findIndex((g) => g.status === "active");
  return (
    <div className={s.rail} aria-label={t("ideas.chatPointsClear", { clear: gaps.filter((g) => g.status === "clear").length, total: n })}>
      <ChatOpenCount gaps={gaps} className={s.railLeft} />
      {/* The window is as tall as its segments at full size (the active one 81px, the rest 54px, 6px links,
          15px padding), so a short list does not float in an empty window. */}
      <div className={s.railStack} style={{ "--rail-h": Math.min(390, 81 + (n - 1) * 60 + 15) + "px" } as React.CSSProperties}>
        {gaps.map((g, i) => {
          const at = i < n / 3 ? "top" : i >= (n * 2) / 3 ? "bottom" : undefined;
          return (
            <Fragment key={g.id}>
              {i > 0 && <span className={s.link} data-s={g.status === "open" ? "open" : undefined} />}
              <span role="button" tabIndex={0} data-rail-seg="1" className={s.seg} data-s={g.status} data-hot={hover === g.id || open === g.id} aria-label={g.label + " — " + t(STATUS[g.status])} aria-expanded={open === g.id}
                onMouseEnter={() => setHover(g.id)} onMouseLeave={() => setHover((h) => (h === g.id ? null : h))}
                onClick={() => setOpen((o) => (o === g.id ? null : g.id))} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen((o) => (o === g.id ? null : g.id)); } }}>
                {g.status === "clear" && <svg width="7.5" height="7.5" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5.2l2 2 4-4.4" fill="none" stroke="var(--nh-on-brand)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                {g.status === "active" ? String(active + 1) : g.status === "unknown" ? "?" : ""}
                {hover === g.id && open !== g.id && <span className={s.tip}>{g.label}</span>}
                {open === g.id && (
                  <div className={s.pop} data-at={at} role="dialog" aria-label={g.label} onClick={(e) => e.stopPropagation()}>
                    <div className={s.popHead}>
                      <span className={s.popTitle}>{g.label}</span>
                      <span className={s.popStatus}>{t(STATUS[g.status])}</span>
                      <button type="button" className={s.popX} title={t("common.close")} aria-label={t("common.close")} onClick={() => setOpen(null)}><Icon name="x" size={7.5} width={3} /></button>
                    </div>
                    {g.ask && !repeatsAsk(g) && (
                      <div className={s.popBlock}>
                        <span className={s.popKey}>{g.status === "unknown" ? t("ideas.chatKeyUnknown") : g.status === "active" ? t("ideas.chatKeyActive") : t("ideas.chatKeyOpen")}</span>
                        <span>{g.ask}</span>
                      </div>
                    )}
                    {(g.status === "open" || g.status === "unknown") && <button type="button" className={s.askNow} onClick={() => { setOpen(null); onAsk(g); }}>{t("ideas.chatAskNow")}</button>}
                  </div>
                )}
              </span>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
