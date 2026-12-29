"use client";
// The open case's idea half on the dashboard (DashboardView -> OverviewIdea): its brief, steps, wait, files and
// versions as props, and its edits going out as the next version.
import { madeUpProfiles } from "@/components/workspace/samples";
import type { Act, Look, Shell } from "@/components/workspace/types";
import type { T } from "@/i18n";
import type { ReducedCase } from "@/features/cases/reducer";
import { overviewSteps, raisedWith, type DashRow } from "@/features/cases/rows";
import { onDeskOf, rescoresOn } from "@/features/cases/selectors";
import { extOf } from "@/features/ideas/brief";
import { briefForCase } from "@/features/ideas/case-brief";
import type { DeskLabel } from "@/features/overview/rows";
import { loadRaised } from "@/components/workspace/raised";
import { loadShots } from "@/lib/shots";
import { mayReviseIdea } from "@/features/projects/sidebar";
import { applyIdeaEdits, applyPageEdits, ideaContent } from "@/features/ideas/edits";
import type { useIdeaEdits } from "./ideaEditsPreview";
import { RaiserStatus } from "@/components/cases/RaiserStatus";
import { raiserBox } from "@/features/cases/raiser-box";
import { IdeaSteps } from "@/components/cases/IdeaSteps";
import { questionOpen, reviseThenAnswer } from "@/features/cases/case-actions";
import type { IdeaMode, OverviewIdeaProps } from "./OverviewIdea";
import { running } from "./dashboardList";

type Edits = ReturnType<typeof useIdeaEdits>;
type Args = {
  look: Look; act: Act; showToast: Shell["showToast"]; t: T; c: ReducedCase; row: DashRow; desk: DeskLabel; inPage: boolean;
  mode: IdeaMode; setMode: (m: IdeaMode) => void; closeCase: () => void;
  ideaEdits: Edits[0]; addIdeaEdits: Edits[1];
};

/** The idea card's props for the open case, and the brief they were built from (its feed goes to the chats). */
export function caseIdeaProps({ look, act, showToast, t, c, row, desk, inPage, mode, setMode, closeCase, ideaEdits, addIdeaEdits }: Args) {
  const { seed, log, tenant, me, f, flag } = look;
  const isMe = (userId: string | null | undefined) => me.userId !== null && userId === me.userId;
  const P = seed.promiseDays;
  const briefCtx = { people: seed.people, depts: seed.depts, ideas: seed.ideas, profileOf: madeUpProfiles(look), t };
  const raised = raisedWith(c);
  const added = rescoresOn(log, c.id);
  // The written brief when there is one: the static demo's, or what the raise page saved when it was published here.
  const brief = applyIdeaEdits(briefForCase(c, { ...briefCtx, briefs: { ...seed.briefs, ...loadRaised(tenant.slug) } }, {
    promiseDays: P, viewer: me, affected: row.affected, attachments: raised.attachments, updates: added.length,
    passTo: "", history: "", side: onDeskOf(c, me) && !row.mine ? "desk" : "raiser",
  }), ideaEdits);
  const late = row.open && row.overdue;
  // A new text while the desk's question is open also answers it, so it goes back to the desk (as in VersionsPanel).
  // A title alone answers nothing: the question stays open and the raiser can still answer it.
  const revise = async (body: string | undefined, title?: string) => {
    const version = c.versions.length + 1;
    const answers = body !== undefined && questionOpen(c);
    const ok = await reviseThenAnswer({ revise: () => act.revise(c.id, body ?? c.body, title), answer: (text) => act.answer(c.id, text) }, version, answers);
    if (ok) showToast(answers ? t("team.ideaEditAnswered", { version, name: c.question?.by ?? "" }) : t("team.ideaEditSaved", { version }));
  };
  const ideaProps: OverviewIdeaProps = {
    // A problem says so where the idea says who raised it (DESIGN_RULES §2: told apart by a label); the band of old is gone.
    id: c.id, title: c.title, raised: f(c.raisedDay), dept: (c.kind === "problem" ? t("team.ideaKindProblem") + " · " : "") + (row.mine ? "" : c.from + " · ") + c.fromDept,
    steps: overviewSteps(c, f, row.mine, look.locale, look.S.projects.find((x) => x.id === c.decided?.projectId)?.startedDay ?? null), desk, deskBelow: !inPage && onDeskOf(c, me) && !row.mine,
    // One card from the title to what happens next (Paper "KEEP · Inbox idea · steps open"): the steps before the yes sit under the stage line.
    below: inPage ? undefined : <IdeaSteps key={"steps-" + c.id} c={c} inHead />,
    // What came back to the raiser, with its moves (Paper "KEEP · Progress · sent back / not taken on / now a project").
    status: row.mine && !inPage && raiserBox(c) ? <RaiserStatus c={c} box={raiserBox(c)!} /> : undefined,
    wait: {
      text: !running(row) ? t("team.dashWaitAnswered", { n: row.clock }) : late ? t("team.dashWaitLate", { n: row.clock, days: P }) : t(row.paused ? "team.dashWaitOpenPaused" : "team.dashWaitOpen", { n: row.clock, days: P }),
      pct: Math.min(100, (row.clock / P) * 100), tone: !running(row) ? "done" : late ? "late" : "open",
    },
    brief,
    // What the raise page attached (the idea document, PDFs, sheets), then the screenshots kept in this browser.
    files: [...brief.files.map((x) => ({ name: x.name, ext: x.ext || "FILE", meta: x.size || t("team.dashFile") })), ...loadShots(tenant.slug, c.id).map((x) => ({ name: x.name, ext: extOf(x.name) || "IMG", meta: t("team.dashScreenshot") }))],
    added: added.map((m) => ({ text: m.text, when: f(m.day) + (isMe(m.byUserId) ? "" : " · " + m.by) })),
    versions: c.versions.length > 1 ? c.versions.map((v) => ({ n: v.version, when: f(v.day), title: v.title })) : [],
    mode, onMode: setMode, onClose: inPage ? undefined : closeCase, inProject: inPage,
    // The raiser edits it while open, the project lead after its yes (features/cases/permissions.ts, case.revised): the
    // title and text go out as the next version; Affects and Context stay in this browser for now.
    edit: mayReviseIdea(c, me.userId, look.S.projects) ? {
      onSave: (ch) => {
        if (ch.affects || ch.context !== undefined || ch.prompts) addIdeaEdits({ ...(ch.affects ? { affects: ch.affects } : {}), ...(ch.context !== undefined ? { context: ch.context } : {}), ...(ch.prompts ? { prompts: ch.prompts } : {}) });
        if (ch.title !== undefined || ch.body !== undefined) {
          revise(ch.body, ch.title);
        }
      },
    } : null,
  };
  // In the projects frame the idea's parts follow the raise card and are edited its way (Paper "Idea · editing"):
  // the author's lines stay in Context, the system's move to Who, which is read only.
  if (flag("projects")) {
    const sys = { worth: t("brief.worth"), routedAs: t("brief.flaggedAs"), drop: [t("brief.ownerOnMap"), t("brief.openFor"), t("brief.history")] };
    const relabel = (label: string) => (label === sys.worth ? t("team.ideaWorth") : label === sys.routedAs ? t("team.ideaRoutedAs") : label);
    ideaProps.page = {
      content: applyPageEdits(ideaContent(brief, c.title, ideaProps.files, sys), ideaEdits),
      who: {
        raisedBy: brief.author.name + (!brief.author.anonymous && brief.author.role && brief.author.role !== brief.author.dept ? " · " + brief.author.role : ""),
        team: brief.author.dept || null,
        routing: brief.routing.map((r) => ({ name: r.name, role: r.role ?? "", why: r.why ?? "" })),
        lines: brief.prompts.filter((x) => [sys.worth, sys.routedAs, ...sys.drop].includes(x.label)).map((x) => ({ label: relabel(x.label), text: x.text })),
      },
      depts: seed.depts.map((d) => d.name), nextVersion: c.versions.length + 1,
      onSave: ideaProps.edit ? (ch) => {
        const { title, description, ...rest } = ch;
        if (Object.keys(rest).length) addIdeaEdits(rest);
        if (title !== undefined || description !== undefined) {
          revise(description, title);
        }
      } : null,
    };
  }
  return { ideaProps, brief };
}
