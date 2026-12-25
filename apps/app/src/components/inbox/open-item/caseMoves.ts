// What each move on an open case does: most open their sheet, a few act at once.
import { missingRuleApprovals, onStepsWay } from "@/features/cases/rule-steps";
import { yesBlockedBy } from "@/features/cases/steps";
import type { ReducedCase } from "@/features/cases/reducer";
import type { IdeaBrief } from "@/features/ideas/brief";
import { ideaPath } from "@/features/ideas/page-path";
import { markSetupIntent } from "@/lib/setup-intent";
import { passOnTo } from "./caseBrief";
import type { OpenItemContext } from "./facts";
import { printIdea } from "./printIdea";

/** `push` opens a page of the app. */
export function caseMoves(o: OpenItemContext, c: ReducedCase, brief: IdeaBrief, push: (path: string) => void): (key: string) => void {
  const { look, act, openSheet, showToast, t } = o;
  const { S, f, actor, actorUserId } = look;
  const projects = look.flag("projects");

  // One step from the Inbox (Paper "Set up · 1", Kevin 4 Dec 2026): on the steps way, once nothing holds the yes back, Set up project
  // says yes with the desk as lead and opens the draft with its Set up window. Another lead, an open project to add it to, or a note
  // to the raiser: the sheet, under More.
  const isOneStep = projects && onStepsWay(c) && yesBlockedBy(c) === null && missingRuleApprovals(c, S).length === 0;
  const setUpAsLead = (userId: string) => {
    const id = act.accept(c.id, { lead: { userId, name: actor } });
    showToast(t("shell.acceptDoneSetup", { from: c.from }));
    markSetupIntent(id);
    push(look.href("/projects/" + encodeURIComponent(id) + "?setup=1"));
  };
  const sayYes = () => {
    if (isOneStep && actorUserId !== null) setUpAsLead(actorUserId);
    else if (projects) openSheet("accept", c.id);
    else {
      act.decide(c.id, "yes");
      showToast(t("leader.toastYes", { n: c.clock, name: c.from }));
    }
  };
  const copyLink = () => {
    const link = window.location.origin + look.href(ideaPath(c.id));
    void navigator.clipboard?.writeText(link).then(() => showToast(t("inbox.decideCopied")), () => undefined);
  };

  return (key) => {
    switch (key) {
      case "yes": return sayYes();
      case "yesWith": return projects ? openSheet("accept", c.id) : undefined;
      case "hand": return openSheet("hand", c.id, { picked: passOnTo(o, c) });
      case "no": case "ask": case "discuss": case "checkin": case "invite": case "merge": return openSheet(key, c.id);
      case "pdf": return printIdea(c, brief, f(c.raisedDay));
      case "copy": return copyLink();
    }
  };
}
