// A dialog drawn by hand has to bring its own Escape, Tab and focus, and 14 in the settings had none of them. So a modal
// dialog is a DialogPanel (components/ui/DialogPanel.tsx), except for the ones listed.
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DialogPanel } from "@/components/ui/DialogPanel";
import { againstAllowList, filesUnder, read } from "../../design/guard";

const BY_HAND: Record<string, string> = {
  "src/components/ui/DialogPanel.tsx": "the panel itself",
  "src/components/projects/draft/SetupDialog.tsx": "useDialogKeys in useSetupDialog.ts",
  "src/components/projects/page/AddPageDialog.tsx": "useDialogKeys: Escape first closes what is open inside",
  "src/components/projects/steps/StepPanel.tsx": "keys on the panel (useStepPanel.ts): the board under it closes on Escape too",
  "src/components/projects/StepDetail.tsx": "the old project page: Escape only",
  "src/components/shell/Frame.tsx": "Escape in useShellUi.ts",
  "src/components/shell/ModelSheet.tsx": "Escape in useShellUi.ts",
  "src/components/cases/YourMovePhoneBar.tsx": "a phone's sheet: Escape only",
  "src/components/dashboard/team/OverviewPhone.tsx": "a phone's sheet: Escape only",
  "src/components/report/ReportButton.tsx": "Escape and focus in useReport.ts",
  "src/components/ideas/DeskFinding.tsx": "a wait, nothing to press",
  "src/components/ideas/PreviewLoading.tsx": "a wait, nothing to press",
};

describe("modal dialogs", () => {
  it("are a DialogPanel, unless they are listed", () => {
    const found = filesUnder("src", ".tsx").filter((f) => /aria-modal="true"/.test(read(f)));
    expect(againstAllowList(found, BY_HAND)).toEqual({ fresh: [], fixed: [] });
  });

  it("a DialogPanel says it is a modal dialog and can take the focus; a form stays a form", () => {
    const div = html(h(DialogPanel, { onEscape: () => {}, "aria-label": "Seats" }));
    expect(div).toBe('<div tabindex="-1" role="dialog" aria-modal="true" aria-label="Seats"></div>');
    expect(html(h(DialogPanel, { as: "form", role: "alertdialog", onEscape: () => {} }))).toMatch(/^<form [^>]*role="alertdialog"/);
  });
});
