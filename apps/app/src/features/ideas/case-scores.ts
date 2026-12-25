// The five scores of a case that nobody wrote a brief for, each with the facts behind it. Built only from the case's own
// facts, the routing map and the promise clock; every row cites one of the three.
import type { Block, Source } from "@/features/company/written-brief";
import type { CaseReading } from "./case-facts";

type SourceKey = "case" | "map" | "promise";
export type CaseScore = { label: string; value: number; note: string; blocks: Block[] };

/** Rounded to 5, between 10 and 95: nothing about a case is certain. */
const round5 = (n: number) => Math.max(10, Math.min(95, Math.round(n / 5) * 5));

const fact = (k: string, v: string, source: SourceKey) => ({ k, v, c: [source] });

/** The sources a case's scores cite, by key. */
export function caseSources({ c, f, t }: CaseReading): Record<SourceKey, Source> {
  return {
    case: { name: c.title, where: t("brief.sourceCaseWhere", { name: c.from }), ext: "IDEA" },
    map: { name: t("brief.sourceMap"), where: t("brief.sourceMapWhere"), ext: "DATA" },
    promise: { name: t("brief.sourcePromise", { days: f.promiseDays }), where: t("brief.sourcePromiseWhere"), ext: "DATA" },
  };
}

function valueScore({ c, t }: CaseReading): CaseScore {
  const items = [fact(t("brief.worth"), c.upside || t("brief.notStated"), "case")];
  if (c.reason) items.push(fact(t("brief.flaggedAs"), c.reason, "case"));
  return {
    label: t("brief.scoreValue"),
    value: c.upside ? 80 : 40,
    note: c.upside ? t("brief.noteWorth", { upside: c.upside }) : t("brief.noteNoWorth"),
    blocks: [{ t: "facts", items }],
  };
}

function fitScore({ c: { route }, t }: CaseReading): CaseScore {
  const label = t("brief.scoreFit");
  if (!route) {
    const blocks: Block[] = [{ t: "text", h: t("brief.noMatchTitle"), p: t("brief.noMatchText"), c: ["map"] }];
    return { label, value: 35, note: t("brief.noteNoFit"), blocks };
  }
  const items = [
    fact(t("brief.decisionType"), route.type, "map"),
    fact(t("brief.owner"), route.owner.name + " · " + route.owner.role, "map"),
    fact(t("brief.deputy"), route.deputy, "map"),
    fact(t("brief.usualWait"), route.wait, "map"),
  ];
  return { label, value: 85, note: t("brief.noteFits", { type: route.type }), blocks: [{ t: "facts", items }] };
}

function detailScore({ c, f, t }: CaseReading): CaseScore {
  const body = c.body.trim();
  const words = body ? body.split(/\s+/).length : 0;
  const attached = f.attachments ? t("brief.attachedShort", { n: f.attachments }) : null;
  const items = [
    fact(t("brief.description"), t("brief.wordCount", { n: words }), "case"),
    fact(t("brief.evidence"), attached ?? t("brief.noneAttached"), "case"),
    fact(t("brief.newInformation"), f.updates ? t("brief.updatesSince", { count: f.updates }) : t("brief.noneSinceRaised"), "case"),
  ];
  return {
    label: t("brief.scoreDetail"),
    value: round5(35 + words * 1.2 + (f.attachments ? 15 : 0) + f.updates * 5),
    note: t("brief.noteDetail", { words, evidence: attached ?? t("brief.noEvidence") }),
    blocks: [{ t: "facts", items }],
  };
}

function urgencyScore({ c, f: { promiseDays }, t, daysLeft }: CaseReading): CaseScore {
  const openFor = t("brief.daysPlain", { n: c.clock });
  const items = [
    fact(t("brief.openFor"), c.status === "asked" ? t("brief.clockPausedParen", { days: openFor }) : openFor, "case"),
    fact(t("brief.promise"), t("brief.daysPlain", { n: promiseDays }), "promise"),
    fact(t("brief.now"), daysLeft >= 0 ? t("brief.daysLeft", { n: daysLeft }) : t("brief.daysPastPromise", { n: -daysLeft }), "promise"),
  ];
  return {
    label: t("brief.scoreUrgency"),
    value: round5(30 + (c.clock / Math.max(1, promiseDays)) * 50),
    note: t("brief.noteUrgency", { clock: c.clock, days: promiseDays }),
    blocks: [{ t: "facts", items }],
  };
}

function supportScore({ f: { affected }, t }: CaseReading): CaseScore {
  const n = affected.length;
  const names = affected.slice(0, 4).join(", ") + (n > 4 ? " +" + (n - 4) : "");
  return {
    label: t("brief.scoreSupport"),
    value: round5(35 + n * 15),
    note: n ? t("brief.noteSupport", { count: n }) : t("brief.noteNoSupport"),
    blocks: [{ t: "facts", items: [fact(t("brief.standBehind"), n ? names : t("brief.nobodyYet"), "case")] }],
  };
}

export const caseScores = (r: CaseReading): CaseScore[] => [valueScore(r), fitScore(r), detailScore(r), urgencyScore(r), supportScore(r)];
