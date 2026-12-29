// An idea's brief in the look of the dashboard's idea card (shared/Brief*.tsx draw it).
import type { BriefStyles } from "../shared/briefStyles";
import s from "./Overview.module.css";

export const BRIEF: BriefStyles = {
  section: s.sec, label: s.dept, list: s.list, row: s.li, num: s.liNum, main: s.liMain, text: s.liText, title: s.liTitle, sub: s.liSub, end: s.liEnd,
  status: s.liStatus, cite: s.c, panelCite: s.citeDark, fileType: s.liExt, fileMain: s.liMain,
  facts: s.kv, key: s.factLabel, value: s.text,
  bars: s.barsBox, barLabel: s.barLabel, track: s.barTrack, fill: s.barFill, barValue: s.d,
  timeline: s.timeline, step: s.timelineStep, stepBar: s.timelineBar, stepWhen: s.stage, stepWhat: s.what,
  para: s.p, quote: s.q, quoteBy: s.metaRow, person: s.who, avatar: s.ini, role: s.count, split: s.split, side: s.sec,
};
