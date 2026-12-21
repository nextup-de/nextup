// Every server action refuses input of the wrong shape with `badInput()`, before it reads the session or the
// database (server/actions/input.ts). One case per action file under server/actions/settings.
import { describe, expect, it } from "vitest";
import { BAD_INPUT } from "@/server/actions/input";
import { recordAgreementAction } from "@/server/actions/settings/agreements";
import { declineSystemAction, reopenSystemAction } from "@/server/actions/settings/declined";

const refused = { ok: false, error: BAD_INPUT };
// What a hand-made call can send that the screens never do.
const notText = 42 as unknown as string;
const notForm = { slug: "acme" } as unknown as FormData;
void notForm;

describe("settings actions refuse input of the wrong shape", () => {
  it("agreements", async () => {
    expect(await recordAgreementAction(notText, { kind: "dpa", status: "signed" })).toEqual(refused);
    expect(await recordAgreementAction("acme", "dpa" as never)).toEqual(refused);
  });
  it("declined", async () => {
    expect(await declineSystemAction("acme", "jira", notText)).toEqual(refused);
    expect(await reopenSystemAction("acme", notText)).toEqual(refused);
  });
});
