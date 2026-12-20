"use client";
import { Fragment } from "react";
import { initialsOf } from "@/components/dashboard/leader/IdeaParts";
import { useT } from "@/i18n/client";
import type { NumberedBlock } from "@/features/ideas/brief";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import { Cites } from "./Cites";

// One reasoning block in the design's four shapes; steps read as facts, a split as two texts.
export function Block({ b }: { b: NumberedBlock }) {
  const t = useT();
  switch (b.t) {
    case "text":
      return <div className={s.sec}><span className={s.dept}>{b.h}</span><p className={s.p}>{b.p}<Cites ns={b.cites} /></p></div>;
    case "facts":
      return <div className={s.kv}>{b.items.map((fa) => <Fragment key={fa.k}><span className={s.label4}>{fa.k}</span><span className={s.text}>{fa.v}<Cites ns={fa.cites} dark /></span></Fragment>)}</div>;
    case "steps":
      return <div className={s.kv}>{b.items.map((st) => <Fragment key={st.label}><span className={s.label4}>{st.dur}</span><span className={s.text}>{st.label} · {st.owner}<Cites ns={st.cites} dark /></span></Fragment>)}</div>;
    case "compare":
      return (
        <div className={s.div58}>
          <span className={s.label4}>{b.title}<Cites ns={b.cites} dark /></span>
          {b.rows.map((r) => (
            <div key={r.label} className={s.div59}>
              <span className={s.label7}>{r.label}</span>
              <div className={s.div60}><div className={s.div61} style={{ width: r.pct + "%" }} /></div>
              <span className={s.d}>{r.display}</span>
            </div>
          ))}
        </div>
      );
    case "quote":
      return (
        <div className={s.sec}>
          <span className={s.dept}>{b.h}</span>
          <p className={s.q}>“{b.q}”<Cites ns={b.cites} /></p>
          <div className={s.div16}><span className={s.who}><span className={s.ini} data-avatar={avatarTone(b.who)}>{initialsOf(b.who)}</span>{b.who}</span><span className={s.count}>{b.role}</span></div>
        </div>
      );
    case "split":
      return (
        <>
          <div className={s.sec}><span className={s.dept}>{t("team.ideaPullingUp")}</span>{b.ups.map((u) => <p key={u.t} className={s.p}>{u.t}<Cites ns={u.cites} /></p>)}</div>
          <div className={s.sec}><span className={s.dept}>{t("team.ideaHoldingBack")}</span>{b.downs.map((u) => <p key={u.t} className={s.p}>{u.t}<Cites ns={u.cites} /></p>)}</div>
        </>
      );
  }
}
