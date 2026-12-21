// Every server action refuses input of the wrong shape with `badInput()`, before it reads the session or the
// database (server/actions/input.ts). One case per action file of the console, sign-in and report actions; an
// action that does not answer with an ActionResult gives the refusal it already gives.
import { describe, expect, it } from "vitest";
import { BAD_INPUT } from "@/server/actions/input";
import { adminSignIn, adminSignOut, issueLoginCodesAction, setEntraTenantAction, setStackAdminAction } from "@/server/actions/admin";
import { deleteDocumentAction, saveAssistSettingsAction } from "@/server/actions/assist-admin";
import { codeLogin, demoSignIn, findCompany, signOut } from "@/server/actions/auth";
import { saveConsoleAi, saveConsoleJira, setConsoleJiraOn, setConsoleM365, testConsoleJira } from "@/server/actions/console-connectors";
import { saveDesignDefaultsAction } from "@/server/actions/design";
import { setDirectoryAction } from "@/server/actions/directory-admin";
import { saveIdeaSettingsAction } from "@/server/actions/ideas-admin";
import { disconnectM365Action } from "@/server/actions/m365";
import { saveSuccessFactorsAction } from "@/server/actions/successfactors-admin";
import { supportSignIn } from "@/server/actions/support-access";
import { reportFromAdmin, reportTicket } from "@/server/actions/tickets";

const refused = { ok: false, error: BAD_INPUT };
const invalid = { ok: false, code: "invalid" };
// The connector, assistant and idea-studio actions return ActionResult: the same refusal under `error`.
const connectorRefused = { ok: false, error: "invalid" };
// What a hand-made call can send that the screens never do.
const notText = 42 as unknown as string;
const notForm = { slug: "acme" } as unknown as FormData;
const notFlag = "on" as unknown as boolean;
const redirectedTo = (path: string) => ({ digest: expect.stringContaining(`;${path};`) });
const withFile = (name: string) => {
  const form = new FormData();
  form.set(name, new Blob(["x"]), "x.txt");
  return form;
};

describe("console actions refuse input of the wrong shape", () => {
  it("admin", async () => {
    expect(await adminSignIn({}, notForm)).toEqual({ error: "That is not a valid admin sign-in." });
    await expect(adminSignOut(notForm)).rejects.toMatchObject(redirectedTo("/admin/login"));
    expect(await issueLoginCodesAction({}, withFile("userId"))).toEqual({ error: "No such person in this company." });
    expect(await setStackAdminAction({}, notForm)).toEqual({ error: "No such person in this company." });
    expect(await setEntraTenantAction({}, withFile("tenantId"))).toEqual({ error: "No such company." });
  });
  it("assist-admin", async () => {
    expect(await saveAssistSettingsAction(null, notForm)).toEqual(connectorRefused);
    expect(await deleteDocumentAction(withFile("id"))).toBeUndefined();
  });
  it("auth", async () => {
    expect(await codeLogin({}, notForm)).toEqual({ error: "That code doesn't open this company. Check for a typo, or ask your team leader for a new one." });
    await expect(demoSignIn(notForm)).rejects.toMatchObject(redirectedTo("/login"));
    expect(await findCompany({}, withFile("email"))).toEqual({ error: "Enter your work email or your company's NextUp name." });
    await expect(signOut(notText)).rejects.toMatchObject(redirectedTo("/login"));
  });
  it("console-connectors", async () => {
    expect(await testConsoleJira("jira")).toEqual({ ...invalid, checks: [], account: null, issueTypes: [] });
    expect(await saveConsoleJira(null)).toEqual(connectorRefused);
    expect(await setConsoleJiraOn(notFlag)).toEqual(connectorRefused);
    expect(await setConsoleM365(notFlag)).toEqual(connectorRefused);
    expect(await saveConsoleAi(["anthropic"])).toEqual(connectorRefused);
  });
  it("design", async () => {
    expect(await saveDesignDefaultsAction("dots" as never)).toEqual(refused);
  });
  it("directory-admin", async () => {
    expect(await setDirectoryAction(true, notText)).toEqual(connectorRefused);
  });
  it("ideas-admin", async () => {
    expect(await saveIdeaSettingsAction(null, withFile("publishThreshold"))).toEqual(connectorRefused);
  });
  it("m365", async () => {
    expect(await disconnectM365Action(notForm)).toBeUndefined();
  });
  it("successfactors-admin", async () => {
    expect(await saveSuccessFactorsAction("key")).toEqual(connectorRefused);
  });
  it("support-access", async () => {
    expect(await supportSignIn(notText)).toEqual({ error: "That support code does not open anything." });
  });
  it("tickets", async () => {
    expect(await reportTicket(notText, {})).toEqual(refused);
    expect(await reportFromAdmin("bug")).toEqual(refused);
  });
});
