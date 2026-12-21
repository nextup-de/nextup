// Every server action refuses input of the wrong shape with `badInput()`, before it reads the session or the
// database (server/actions/input.ts). One case per action file under server/actions/settings.
import { describe, expect, it } from "vitest";
import { BAD_INPUT } from "@/server/actions/input";
import {
  addRoleAction, addRoleWithSeatsAction, addSeatAction, addUnitAction, linkSeatAction, moveRouteAction, removeRoleAction,
  removeRouteAction, removeSeatAction, removeUnitAction, saveRouteAction, updateRoleAction, updateUnitAction,
} from "@/server/actions/settings/org";
import { savePilotReportRecipientsAction, sendMeThisWeekAction } from "@/server/actions/settings/pilot-report";
import {
  loadPrivacyPage, previewRetention, reportScreenshotsAllowed, saveRetentionAction, saveScreenshotsAction,
} from "@/server/actions/settings/privacy";
import { discardContextDraftAction, saveContextReviewAction, startContextRunAction } from "@/server/actions/settings/setup-context";
import {
  refreshSamlMetadataAction, replaceScimTokenAction, saveLogExportAction, saveOidcAction, saveSamlAction, sendTestRecordAction,
  setLogExportOnAction, setOidcOnAction, setSamlOnAction, setScimOnAction,
} from "@/server/actions/settings/sign-in";
import { endSupportAction, extendSupportAction, grantSupportAction } from "@/server/actions/settings/support";
import { sendTestCardAction, setTeamsOnAction } from "@/server/actions/settings/teams";
import { adminResetTotpAction, enrolledManagersAction, resetTotpAction } from "@/server/actions/settings/totp-reset";
import {
  createWebhookAction, deleteWebhookAction, dropOldSecretAction, retryDeliveryAction, rotateSecretAction, setWebhooksSendingAction,
  updateWebhookAction,
} from "@/server/actions/settings/webhooks";

const refused = { ok: false, error: BAD_INPUT };
// What a hand-made call can send that the screens never do.
const notText = 42 as unknown as string;
const notForm = { slug: "acme" } as unknown as FormData;
const notOn = "yes" as unknown as boolean;
const unit = { key: "ENG", name: "Engineering", kind: "dept", headcount: 3, parentId: null };
const role = { orgUnitId: "u1", title: "Lead", reportsToId: null, decides: [], spendLimitEur: null };
const route = { key: "r1", type: "Tools", keywords: ["tool"], ownerRoleId: "r", deputyRoleId: null, buddyRoleId: null, wait: "1d" };

describe("settings actions refuse input of the wrong shape (b)", () => {
  it("org", async () => {
    expect(await addUnitAction("acme", { ...unit, headcount: "3" as unknown as number })).toEqual(refused);
    expect(await updateUnitAction("acme", notText, unit)).toEqual(refused);
    expect(await removeUnitAction(notText, "u1")).toEqual(refused);
    expect(await addRoleAction("acme", { ...role, decides: "tools" as unknown as string[] })).toEqual(refused);
    expect(await addRoleWithSeatsAction("acme", role, [{ name: notText, userId: null }])).toEqual(refused);
    expect(await updateRoleAction("acme", "r1", { ...role, title: notText })).toEqual(refused);
    expect(await removeRoleAction("acme", notText)).toEqual(refused);
    expect(await addSeatAction("acme", "r1", "Seat", undefined as unknown as null)).toEqual(refused);
    expect(await linkSeatAction("acme", "s1", notText)).toEqual(refused);
    expect(await removeSeatAction("acme", notText)).toEqual(refused);
    expect(await saveRouteAction("acme", { ...route, keywords: [notText] })).toEqual(refused);
    expect(await removeRouteAction("acme", notText)).toEqual(refused);
    expect(await moveRouteAction("acme", "x1", 1 as unknown as "up")).toEqual(refused);
  });
  it("pilot-report", async () => {
    expect(await savePilotReportRecipientsAction(null, notForm)).toEqual(refused);
    expect(await sendMeThisWeekAction(null, notForm)).toEqual(refused);
  });
  it("privacy", async () => {
    expect(await loadPrivacyPage(notText)).toBeNull();
    expect(await previewRetention("acme", "assist_turns", "30" as unknown as number)).toBeNull();
    expect(await saveRetentionAction("acme", "30" as never)).toEqual(refused);
    expect(await saveScreenshotsAction("acme", notOn)).toEqual(refused);
    expect(await reportScreenshotsAllowed(notText)).toBe(false);
  });
  it("setup-context", async () => {
    expect(await startContextRunAction(notText)).toEqual(refused);
    expect(await saveContextReviewAction(null, notForm)).toEqual(refused);
    expect(await discardContextDraftAction(notText)).toEqual(refused);
  });
  it("sign-in", async () => {
    expect(await saveOidcAction("acme", "issuer" as never)).toEqual(refused);
    expect(await setOidcOnAction("acme", notOn)).toEqual(refused);
    expect(await saveSamlAction(notText, {})).toEqual(refused);
    expect(await refreshSamlMetadataAction(notText)).toEqual(refused);
    expect(await setSamlOnAction("acme", notOn)).toEqual(refused);
    expect(await setScimOnAction(notText, true)).toEqual(refused);
    expect(await replaceScimTokenAction(notText)).toEqual(refused);
    expect(await saveLogExportAction("acme", null as never)).toEqual(refused);
    expect(await setLogExportOnAction("acme", notOn)).toEqual(refused);
    expect(await sendTestRecordAction(notText)).toEqual(refused);
  });
  it("support", async () => {
    expect(await grantSupportAction("acme", { hours: 4, reason: notText })).toEqual(refused);
    expect(await extendSupportAction("acme", { hours: "4" as unknown as number })).toEqual(refused);
    expect(await endSupportAction(notText)).toEqual(refused);
  });
  it("teams", async () => {
    expect(await setTeamsOnAction(null, notForm)).toEqual(refused);
    expect(await sendTestCardAction(null, notForm)).toEqual(refused);
  });
  it("totp-reset", async () => {
    expect(await enrolledManagersAction(notText)).toEqual([]);
    expect(await resetTotpAction("acme", notText)).toEqual(refused);
    expect(await adminResetTotpAction({}, notForm)).toEqual({ error: "No such company." });
  });
  it("webhooks", async () => {
    expect(await createWebhookAction("acme", "https://x.example" as never)).toEqual(refused);
    expect(await updateWebhookAction("acme", { id: notText, url: "https://x.example", events: [] })).toEqual(refused);
    expect(await rotateSecretAction("acme", notText)).toEqual(refused);
    expect(await dropOldSecretAction("acme", notText)).toEqual(refused);
    expect(await deleteWebhookAction("acme", notText)).toEqual(refused);
    expect(await setWebhooksSendingAction("acme", notOn)).toEqual(refused);
    expect(await retryDeliveryAction(notText, "d1")).toEqual(refused);
  });
});
