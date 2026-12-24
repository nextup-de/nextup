// The idea as the raise chat shows it on top (components/ideas/raiseChatView.ts): the details a person typed as rows are stored as
// "*Label* text" lines, and nobody should read the asterisks.
import { expect, it } from "vitest";
import { ideaMsg } from "@/components/ideas/raiseChatView";
import { promptContext } from "@/features/ideas/prompts";
import { createT } from "@/i18n";

it("shows the details as label and text, without asterisks", () => {
  const context = promptContext("Reports get lost at shift change.", [{ label: "Impact", text: "Fewer repeats" }, { label: "Our own row", text: "3 * 4 shifts", custom: true }]);
  const msg = ideaMsg({ t: createT("en"), affected: [], myFiles: [] }, "A reporting screen\n\n" + context);
  expect(msg.text).toBe("A reporting screen");
  expect(msg.idea?.body).toBe("Reports get lost at shift change.\nImpact: Fewer repeats\nOur own row: 3 * 4 shifts");
});
