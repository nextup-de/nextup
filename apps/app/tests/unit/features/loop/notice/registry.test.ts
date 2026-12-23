// REG-C2: the loop mail builders split into one file per area change no mail (REG/D5).
import { describe, expect, it } from "vitest";
import { loopMails } from "../../../../helpers/loop-mails";
import { AGENT_NOTICES } from "@/features/loop/notice/agent";
import { APPROVAL_NOTICES } from "@/features/loop/notice/approval";
import { CASE_NOTICES } from "@/features/loop/notice/case";
import { OVERLOAD_NOTICES } from "@/features/loop/notice/overload";
import { PROJECT_NOTICES } from "@/features/loop/notice/project";
import { BASE_URL, EVENTS, PEOPLE, STATE } from "./registry-fixture";

describe("REG loop notice split", () => {
  it("loopMails on the fixed events is what it was before the split, in German and English", async () => {
    const out = EVENTS.map(({ name, ev }) => {
      const args = { ev, state: STATE, people: PEOPLE, baseUrl: BASE_URL };
      return { name, de: loopMails(args, "de"), en: loopMails(args, "en") };
    });
    await expect(JSON.stringify(out, null, 2)).toMatchFileSnapshot("./snapshot/registry-golden.json");
  });

  it("every case.* type the old switch handled has a builder in CASE_NOTICES, and every project.* one in PROJECT_NOTICES", () => {
    const caseTypes = ["case.discussion", "case.invited", "case.checkin", "case.asked", "case.answered", "case.unanswered", "case.withdrawn", "case.handed", "case.decided", "case.reopened", "case.appealed", "case.appeal.decided", "case.override", "case.revised", "case.step.added", "case.step.answered", "case.step.reminded", "case.commented", "case.merged"];
    const projectTypes = [
      "project.handed", "project.stopped", "project.lead.answered", "project.invited", "project.invite.answered", "project.start.moved", "project.member",
      "project.started", "project.done", "project.measured", "project.measure.confirmed", "project.rewarded",
      // A project that keeps moving (plan MOV, D23); project.howwework tells nobody.
      "project.lead.changed", "project.doneby.moved", "project.paused", "project.resumed", "project.update", "project.lead.vacated",
      // A result that closes properly (plan RES, D18).
      "project.claimed", "project.measure.questioned", "project.help.asked", "project.baseline.confirmed",
    ];
    expect(Object.keys(CASE_NOTICES).sort()).toEqual([...caseTypes].sort());
    expect(Object.keys(PROJECT_NOTICES).sort()).toEqual([...projectTypes].sort());
    for (const type of caseTypes) expect(typeof (CASE_NOTICES as Record<string, unknown>)[type], type).toBe("function");
    for (const type of projectTypes) expect(typeof (PROJECT_NOTICES as Record<string, unknown>)[type], type).toBe("function");
  });

  it("the overload area has OVL's five notices (OVL-N1), the agent area the one notice of an accepted nudge (AGT-K1), the approval area GAT's three builders", () => {
    expect(Object.keys(OVERLOAD_NOTICES)).toEqual(["person.away", "desk.overloaded", "desk.covered", "desk.cleared", "org.seat.vacant"]);
    expect(Object.keys(AGENT_NOTICES)).toEqual(["agent.accepted"]);
    expect(typeof (AGENT_NOTICES as Record<string, unknown>)["agent.accepted"]).toBe("function");
    expect(Object.keys(APPROVAL_NOTICES)).toEqual(["case.reviewed", "case.provisional", "case.approval"]);
  });

  it("a type that is no own key of a map (an inherited name) sends nothing", () => {
    const ev = { id: "x", type: "constructor", actor: "T. Vogel", actorUserId: "u_tv", target: "c_asked", payload: {} };
    expect(loopMails({ ev: ev as never, state: STATE, people: PEOPLE, baseUrl: BASE_URL })).toEqual([]);
  });
});
