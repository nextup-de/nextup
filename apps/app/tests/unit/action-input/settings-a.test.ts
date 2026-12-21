// Every server action refuses input of the wrong shape with `badInput()`, before it reads the session or the
// database (server/actions/input.ts). One case per action file under server/actions/settings (batch a).
import { describe, expect, it } from "vitest";
import { BAD_INPUT } from "@/server/actions/input";
import { createTokenAction, revokeTokenAction } from "@/server/actions/settings/api-tokens";
import { saveApprovalsAction, saveFallbackRoleAction, saveRoutingReviewAction } from "@/server/actions/settings/approvals";
import { removeAreaAction, saveAreaAction, setAreaOnAction } from "@/server/actions/settings/areas";
import { saveCalendarAction, saveCompanyAction, saveRulesAction } from "@/server/actions/settings/company";
import { createDeviceAction, issueFloorCodeAction, newPairCodeAction, removeDeviceAction } from "@/server/actions/settings/floor-devices";
import { checkGoLiveAction, moveStageAction } from "@/server/actions/settings/go-live";
import { addGoalAction, removeGoalAction, updateGoalAction } from "@/server/actions/settings/goals";
import { applyImportAction, checkImportAction } from "@/server/actions/settings/import-export";
import {
  companyTeamsOnAction, myTeamsReachableAction, retryOutboxAction, saveNoticeChannelsAction, saveNotificationsSwitchAction,
} from "@/server/actions/settings/notifications";
import { openCompanyAction, sendInvitationsAgainAction } from "@/server/actions/settings/open";

const refused = { ok: false, error: BAD_INPUT };
// What a hand-made call can send that the screens never do.
const notText = 42 as unknown as string;
const notForm = { slug: "acme" } as unknown as FormData;
const fileIn = (name: string) => {
  const form = new FormData();
  form.set("slug", "acme");
  form.set(name, new File(["x"], "x.txt"));
  return form;
};
const goal = { title: "Faster", kpi: "Days", target: "2", period: "Q4", orgUnitId: null, keywords: ["speed"] };

describe("settings actions (batch a) refuse input of the wrong shape", () => {
  it("api-tokens", async () => {
    expect(await createTokenAction("acme", { name: "x", scopes: "org:read" as unknown as string[], expiry: "30d" })).toEqual(refused);
    expect(await revokeTokenAction("acme", notText)).toEqual(refused);
  });
  it("approvals", async () => {
    expect(await saveApprovalsAction(null, notForm)).toEqual(refused);
    expect(await saveRoutingReviewAction(null, fileIn("triageRole"))).toEqual(refused);
    expect(await saveFallbackRoleAction(null, fileIn("slug"))).toEqual(refused);
  });
  it("areas", async () => {
    expect(await saveAreaAction("acme", { key: "a", name: "A", unitId: "u", roleId: "r", anonymous: "yes" as unknown as boolean, on: true })).toEqual(refused);
    expect(await setAreaOnAction("acme", "a1", "on" as unknown as boolean)).toEqual(refused);
    expect(await removeAreaAction(notText, "a1")).toEqual(refused);
  });
  it("company", async () => {
    expect(await saveCompanyAction(null, notForm)).toEqual(refused);
    expect(await saveRulesAction(null, fileIn("promiseDays"))).toEqual(refused);
    expect(await saveCalendarAction(null, fileIn("workdays"))).toEqual(refused);
  });
  it("floor-devices", async () => {
    expect(await createDeviceAction("acme", { label: notText, areaIds: [] })).toEqual(refused);
    expect(await newPairCodeAction("acme", notText)).toEqual(refused);
    expect(await removeDeviceAction(notText, "d1")).toEqual(refused);
    expect(await issueFloorCodeAction("acme", undefined as unknown as string)).toEqual(refused);
  });
  it("go-live", async () => {
    expect(await checkGoLiveAction(notText)).toEqual(refused);
    expect(await moveStageAction("acme", notText)).toEqual(refused);
  });
  it("goals", async () => {
    expect(await addGoalAction("acme", { ...goal, keywords: "speed" as unknown as string[] })).toEqual(refused);
    expect(await updateGoalAction("acme", notText, goal)).toEqual(refused);
    expect(await removeGoalAction("acme", notText)).toEqual(refused);
  });
  it("import-export", async () => {
    expect(await checkImportAction("acme", notForm)).toEqual(refused);
    expect(await applyImportAction(notText, new FormData())).toEqual(refused);
  });
  it("notifications", async () => {
    expect(await saveNotificationsSwitchAction(null, notForm)).toEqual(refused);
    expect(await saveNoticeChannelsAction("acme", null, fileIn("rule:loop"))).toEqual(refused);
    expect(await companyTeamsOnAction(notText)).toBe(false);
    expect(await myTeamsReachableAction(notText)).toBe(false);
    expect(await retryOutboxAction(null, fileIn("id"))).toEqual(refused);
  });
  it("open", async () => {
    expect(await openCompanyAction(notText)).toEqual(refused);
    expect(await sendInvitationsAgainAction(notText)).toEqual(refused);
  });
});
