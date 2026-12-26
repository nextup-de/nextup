// The discussion stage where it reads the idea's own text and scores: what the case costs and whether it may skip the
// discussion, the decision card with the discussion in it, the versions scored as the raise page scores a draft, and what the
// next check-in should say. Whom to ask and where the rounds stand is in features/cases/discussion.ts. Pure: no React, no storage.
import type { ReducedCase, Version } from "@/features/cases/reducer";
import { splitBody } from "@/features/cases/body";
import type { Comment } from "@/features/cases/selectors";
import { createT, DEFAULT_LOCALE, type Locale } from "@/i18n";
import { formatEuro } from "@/i18n/format";
import { amountEur, benchmark, type BenchmarkContext } from "./benchmarks";
import type { Action, IdeaBrief } from "./brief";
import { dialsOf, dialsUp, type Dial } from "./raise";

// ── Fast lane ─────────────────────────────────────────────────────────────────────────────────

const FREE = /^(none|no spend|no cost|nothing|free|zero|€?\s*0\b)/i;

/** What the case's brief says it costs, in euros: its "*Cost*" fact, if it has one. Null when it does not say. */
export function costEurOf(body: string): number | null {
  const fact = splitBody(body).facts.find((f) => /^(cost|spend|budget)$/i.test(f.label));
  if (!fact) return null;
  if (FREE.test(fact.text.trim())) return 0;
  return amountEur(fact.text);
}

/** Small enough to say yes at once: the stated cost is within the team's spend authority. */
export const fastLane = (body: string, limitEur: number): boolean => {
  const eur = costEurOf(body);
  return eur !== null && eur <= limitEur;
};

// ── The decision card ─────────────────────────────────────────────────────────────────────────

export type DiscussionMode = { fast: boolean; costEur: number | null; limitEur: number };

const action = (key: string, label: string): Action => ({ key, label, live: true });

/**
 * The case's decision card with the discussion stage in it (only call it when the flag is on).
 * An open case gets "Discuss first" next to its four answers; outside the fast lane it is the
 * advice, unless the case belongs on someone else's desk. A case in a discussion offers the
 * check-in until the last one said "ready", then the decision; "Ask" is gone, the discussion asks.
 */
export function withDiscussion(
  brief: IdeaBrief, c: Pick<ReducedCase, "status" | "discussion" | "from">, m: DiscussionMode, locale: Locale = DEFAULT_LOCALE,
): IdeaBrief {
  const t = createT(locale);
  const euro = (n: number) => formatEuro(locale, n);
  if (!brief.actions.length) return brief;
  if (c.status === "open") {
    const actions = [...brief.actions];
    actions.splice(1, 0, action("discuss", t("cases.discussFirst")));
    if (m.fast || brief.rec === "hand") return { ...brief, actions };
    const cost = m.costEur === null ? t("cases.costUnknown") : t("cases.costAbove", { cost: euro(m.costEur), limit: euro(m.limitEur) });
    return {
      ...brief, actions, rec: "discuss",
      recText: t("cases.recDiscuss", { cost }),
      next: t("cases.nextDiscuss"),
    };
  }
  if (c.status !== "discussion" || !c.discussion) return brief;
  const keep = brief.actions.filter((a) => a.key !== "ask");
  if (c.discussion.ready) {
    return { ...brief, actions: keep, rec: "", recText: t("cases.recReady"), next: t("cases.nextDecide"), by: null };
  }
  return {
    ...brief,
    actions: [action("checkin", t("cases.discussCheckIn")), ...keep, action("invite", t("cases.discussInviteMore"))],
    rec: "checkin",
    recText: t("cases.recCheckin"),
    next: t("cases.nextCheckin", { name: c.from }),
  };
}

// ── The check-in draft ────────────────────────────────────────────────────────────────────────

export type CheckinDraft = { open: string[]; note: string };

/** The dials still weak: below `bar` (70 is "Strong" / low cost / low risk, raise.ts levelOf). */
export const weakDials = (dials: readonly Dial[], bar = 70): string[] => dials.filter((d) => !d.scored || d.value < bar).map((d) => d.label);

export type VersionScore = Version & { score: number; dials: Dial[]; up: string[] };

/**
 * What the brain would draft, offline: the new versions and the new comments since the last
 * check-in (or since the discussion started), then the points still open from the latest dials.
 * The desk holder edits it before it is sent.
 */
export function checkinDraft(
  c: Pick<ReducedCase, "discussion">, versions: readonly VersionScore[], comments: readonly Comment[], dials: readonly Dial[],
  locale: Locale = DEFAULT_LOCALE,
): CheckinDraft {
  const t = createT(locale);
  const d = c.discussion;
  const since = d ? (d.rounds.length ? d.rounds[d.rounds.length - 1].day : d.startedDay) : 0;
  const open = weakDials(dials);
  const lines: string[] = [];
  versions.filter((v) => v.version > 1 && v.day >= since).forEach((v) => {
    const before = versions.find((x) => x.version === v.version - 1);
    lines.push(
      t("cases.draftVersion", { version: v.version, by: v.by }) + (before ? t("cases.draftScore", { from: before.score, to: v.score }) : "")
        + (v.up.length ? t("cases.draftBetter", { list: v.up.join(", ") }) : "") + ".",
    );
  });
  comments.filter((m) => m.day >= since).forEach((m) => lines.push(t("cases.draftComment", { by: m.by, text: m.text })));
  const afterCheckin = !!(d && d.rounds.length);
  const head = lines.length
    ? t(afterCheckin ? "cases.draftSinceCheckin" : "cases.draftSinceStart")
    : t(afterCheckin ? "cases.draftNothingCheckin" : "cases.draftNothingStart");
  const tail = open.length ? t("cases.draftOpen", { list: open.join(", ") }) : t("cases.draftCovered");
  return { open, note: [head, ...lines.map((l) => "- " + l), tail].join("\n") };
}

/** A version as the benchmark reads it: its title, then its text. */
export const versionText = (v: Pick<Version, "title" | "body">) => (v.title.trim() + "\n\n" + v.body.trim()).trim();

/**
 * Scores a version the way the raise page scores a draft (features/ideas/benchmarks), against
 * every other case - never against itself, or it would read as "already raised".
 */
export function versionReader(ctx: BenchmarkContext, caseId: string, idea: { affected: readonly string[]; attachments: number }) {
  const others: BenchmarkContext = { ...ctx, cases: ctx.cases.filter((k) => k.id !== caseId) };
  return (v: Pick<Version, "title" | "body">) => {
    const b = benchmark({ text: versionText(v), affected: idea.affected, attachments: idea.attachments }, others);
    return { overall: b.overall, dials: dialsOf(b.parts) };
  };
}

/** Each version with its score and dials, and the dials that got better on the one before (the ▲). */
export function scoreVersions(versions: readonly Version[], read: (v: Version) => { overall: number; dials: Dial[] }): VersionScore[] {
  const out: VersionScore[] = [];
  versions.forEach((v) => {
    const r = read(v);
    const before = out[out.length - 1];
    const up = before ? dialsUp(before.dials, r.dials).map((k) => r.dials.find((x) => x.key === k)?.label ?? k) : [];
    out.push({ ...v, score: v.overall ?? r.overall, dials: r.dials, up });
  });
  return out;
}
