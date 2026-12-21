// The overload and privacy-export screens show an action's `error` as it is, so a malformed call must come back as
// a sentence in the request's language, never the catalog key (server/actions/input.ts › badInputSentence).
import { describe, expect, it, vi } from "vitest";
import { createT, type Locale } from "@/i18n";

let locale: Locale = "en";
vi.mock("@/i18n/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/i18n/server")>()), getLocale: async () => locale }));

const { BAD_INPUT, badInputSentence } = await import("@/server/actions/input");
const { appointCover, endAway, passForDesk, setAway, takeBack } = await import("@/server/actions/overload");
const { markExportDelivered, requestExport } = await import("@/server/actions/privacy-export");

const notText = 42 as unknown as string;

describe("a malformed call is refused with a sentence, not the key", () => {
  it.each<Locale>(["en", "de"])("in %s, from both catalogs", async (l) => {
    locale = l;
    const sentence = await badInputSentence();
    expect(sentence).toBe(createT(l)(BAD_INPUT));
    expect(sentence).not.toBe(BAD_INPUT);
    expect(sentence).not.toContain("errors.");
  });

  it("the overload and privacy-export actions carry it to the screen", async () => {
    locale = "de";
    const sentence = createT("de")(BAD_INPUT);
    const errors = [
      await takeBack({ slug: "acme", caseIds: notText as never }),
      await passForDesk({ slug: "acme", roleId: "r_1", caseIds: ["c_1"], toSeatId: "s_1", why: notText }),
      await appointCover({ slug: notText, roleId: "r_1", seatId: "s_1" }),
      await setAway({ slug: "acme", userId: "u_1", from: "1" as never, to: 2 }),
      await endAway({ slug: "acme", awayId: notText }),
      await requestExport("acme", { kind: "company", deliverTo: "admin", subjectUserId: notText }),
      await markExportDelivered("acme", "e1", notText),
    ].map((r) => ("error" in r ? r.error : undefined));
    expect(errors).toEqual(Array(7).fill(sentence));
  });
});
