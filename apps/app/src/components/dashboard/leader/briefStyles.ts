// An idea's brief in the look of the opened inbox item (shared/Brief*.tsx draw it).
import type { BriefStyles } from "../shared/briefStyles";
import s from "./IdeaDetail.module.css";

export const BRIEF: BriefStyles = {
  section: s.section, label: s.label, list: s.group, row: s.gRow, num: s.gNum, main: s.gMain, text: s.gText, title: s.gTitle, sub: s.gSub, end: s.gEnd,
  status: s.status, cite: s.cite, panelCite: s.cite, fileType: s.srcTag, fileMain: `${s.gMain} ${s.gLine}`,
  facts: s.panel, key: s.panelSub, value: s.panelFg, owner: s.owner,
  bars: `${s.panel} ${s.bars}`, barLabel: s.panelFg, track: s.track, fill: s.fill, barValue: `${s.panelFg} ${s.barVal}`,
  timeline: s.timeline, step: s.step, stepBar: s.stepBar, stepWhen: s.stepWhen, stepWhat: s.stepWhat,
  para: s.para, quote: `${s.para} ${s.quote}`, quoteBy: s.quoteBy, person: s.chip, avatar: s.chipAvatar, role: s.small,
  split: `${s.section} ${s.split}`, side: s.splitSide,
};
