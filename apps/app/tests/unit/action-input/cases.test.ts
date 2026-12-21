// Every server action refuses input of the wrong shape with `badInput()`, before it reads the session or the
// database (server/actions/input.ts). One case per action file of the cases batch; an action whose result has no
// `{ ok: false, error }` refuses with the value it already returns when it finds nothing.
import { describe, expect, it, vi } from "vitest";
import { createT } from "@/i18n";
import { brainCheckinAction, brainProposalAction } from "@/server/actions/brain";
import { loadCaseLog } from "@/server/actions/case-log";
import { deleteAddedAction, resetCompanyAction, switchUserAction } from "@/server/actions/events";
import {
  createIdeaDraftAction, discardIdeaDraftAction, getIdeaDraftAction, ideaRepliesAction, listIdeaDraftsAction, publishIdeaDraftAction, saveIdeaDraftAction,
} from "@/server/actions/ideas";
import { BAD_INPUT } from "@/server/actions/input";
import { exportKpisCsvAction, loadKpisAction } from "@/server/actions/kpis";
import { importMeasuresAction } from "@/server/actions/measures";
import {
  addMemberAction, deactivateMemberAction, deleteMemberAction, inviteMemberAction, issueMemberCodeAction, loadMembers, memberSeatAction,
  reactivateMemberAction, saveMemberDetailsAction, setMemberRoleAction,
} from "@/server/actions/members";
import { messageDeliveryAction, retryMessageAction } from "@/server/actions/message-delivery";
import { exportDashboardCsvAction, saveBaselineAction } from "@/server/actions/metrics";
import { markNoticesReadAction } from "@/server/actions/notices";
import { myNotifyPrefs, setNotifyPrefAction } from "@/server/actions/notify";
import { appointCover, endAway, listAwayTargets, passForDesk, setAway, takeBack } from "@/server/actions/overload";

// The members and overload actions refuse with a sentence in the request's language; outside a request the test names it.
vi.mock("@/i18n/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/i18n/server")>()), getLocale: async () => "en" }));

const refused = { ok: false, error: BAD_INPUT };
const said = { ok: false, error: createT("en")("errors.badInput") };
const saidProblem = { ok: false, error: "refused", problems: [createT("en")("errors.badInput")] };
const saidShare = { done: [], refused: [], error: createT("en")("errors.badInput") };
// What a hand-made call can send that the screens never do.
const notText = 42 as unknown as string;
const notForm = { slug: "acme" } as unknown as FormData;
const withFile = (name: string) => {
  const form = new FormData();
  form.set("slug", "acme");
  form.set(name, new File(["x"], "x.txt"));
  return form;
};

describe("cases actions refuse input of the wrong shape", () => {
  it("brain", async () => {
    expect(await brainProposalAction({ slug: notText, title: "A title", body: "" })).toBeNull();
    expect(await brainCheckinAction({ slug: "acme", caseId: notText })).toBeNull();
  });
  it("case-log", async () => {
    expect(await loadCaseLog("acme", notText)).toEqual({ ok: false });
  });
  it("events", async () => {
    expect(await resetCompanyAction(notText)).toEqual(refused);
    expect(await deleteAddedAction("acme", "c_1" as never)).toEqual(refused);
    expect(await switchUserAction("acme", notText)).toEqual(refused);
  });
  it("ideas", async () => {
    const signedOut = { ok: false, error: "signed-out" };
    expect(await listIdeaDraftsAction({ slug: notText })).toEqual(signedOut);
    expect(await getIdeaDraftAction({ slug: "acme", id: notText })).toEqual(signedOut);
    expect(await createIdeaDraftAction({ slug: notText })).toEqual(signedOut);
    expect(await saveIdeaDraftAction({ slug: "acme", id: notText })).toEqual(signedOut);
    expect(await discardIdeaDraftAction({ slug: "acme", id: notText })).toEqual(signedOut);
    expect(await ideaRepliesAction({ slug: notText })).toEqual(signedOut);
    expect(await publishIdeaDraftAction({ slug: "acme", id: "d_1", caseId: notText })).toEqual({ ok: false, error: "Sign in first." });
  });
  it("kpis", async () => {
    expect(await loadKpisAction("acme", undefined as never)).toEqual(refused);
    expect(await exportKpisCsvAction(notText, { kind: "year" })).toEqual(refused);
  });
  it("measures", async () => {
    expect(await importMeasuresAction("acme", "p_1", "30" as never, { name: "kpi.csv", text: "x" })).toEqual(refused);
  });
  it("members", async () => {
    expect(await loadMembers(notText)).toEqual({ status: "forbidden" });
    expect(await issueMemberCodeAction(null, notForm)).toEqual(said);
    expect(await setMemberRoleAction(null, withFile("role"))).toEqual(said);
    expect(await addMemberAction(null, withFile("name"))).toEqual(saidProblem);
    expect(await inviteMemberAction(null, notForm)).toEqual(saidProblem);
    expect(await memberSeatAction(null, withFile("seatId"))).toEqual(said);
    expect(await deactivateMemberAction(null, notForm)).toEqual(said);
    expect(await reactivateMemberAction(null, withFile("userId"))).toEqual(said);
    expect(await deleteMemberAction(null, notForm)).toEqual(said);
    expect(await saveMemberDetailsAction(null, withFile("email"))).toEqual(said);
  });
  it("message-delivery", async () => {
    expect(await messageDeliveryAction("acme", "e_1" as never)).toEqual({});
    expect(await retryMessageAction("acme", notText)).toBe(false);
  });
  it("metrics", async () => {
    expect(await exportDashboardCsvAction("acme", { kind: "30d", unitId: null }, "team" as never)).toEqual(refused);
    expect(await saveBaselineAction("acme", notForm)).toEqual(refused);
  });
  it("notices", async () => {
    expect(await markNoticesReadAction("acme", [1] as never)).toEqual(refused);
  });
  it("notify", async () => {
    expect(await setNotifyPrefAction("acme", "digest", "yes" as never)).toEqual(refused);
    expect(await myNotifyPrefs(notText)).toEqual([]);
  });
  it("overload", async () => {
    expect(await setAway({ slug: "acme", userId: "u_1", from: "1" as never, to: 2 })).toEqual(said);
    expect(await endAway({ slug: "acme", awayId: notText })).toEqual(said);
    expect(await takeBack({ slug: "acme", caseIds: "c_1" as never })).toEqual(saidShare);
    expect(await listAwayTargets(undefined as never)).toEqual([]);
    expect(await passForDesk({ slug: "acme", roleId: "r_1", caseIds: ["c_1"], toSeatId: "s_1", why: notText })).toEqual(saidShare);
    expect(await appointCover({ slug: notText, roleId: "r_1", seatId: "s_1" })).toEqual(saidShare);
  });
});
