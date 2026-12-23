import { expect, it } from "vitest";
import { projectHub } from "@/i18n/messages/projectHub";

// Whether a key is used is checked by `npm run messages`.
const GROUPS = ["overview", "results", "files", "doc", "checklist", "table", "links", "team", "activity"];

it("HUB strings: locales have identical keys and nonempty messages in the named groups", () => {
  expect(Object.keys(projectHub.de).sort()).toEqual(Object.keys(projectHub.en).sort());
  for (const catalog of [projectHub.en, projectHub.de]) {
    for (const [key, value] of Object.entries(catalog)) {
      expect(GROUPS.some((prefix) => key.startsWith(prefix)), key).toBe(true);
      expect(value.trim().length, key).toBeGreaterThan(0);
    }
  }
});

it("HUB strings: interpolations and plural pairs agree across languages", () => {
  const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const key of Object.keys(projectHub.en) as (keyof typeof projectHub.en)[]) {
    expect(placeholders(projectHub.de[key]), key).toEqual(placeholders(projectHub.en[key]));
  }
});

it("HUB strings: approved Paper wording describes NextUp results, source files and copying a link", () => {
  expect(projectHub.en.resultsColumnTime).toBe("How long a step sits in each column");
  expect(projectHub.en.filesAttachments).toBe("Files from source ideas");
  for (const catalog of [projectHub.en, projectHub.de]) {
    expect(catalog).not.toHaveProperty("resultsAdd");
    expect(catalog).not.toHaveProperty("filesUpload");
    expect(catalog).not.toHaveProperty("overviewShareSend");
    expect(Object.values(catalog).join(" ")).not.toMatch(/Jira goals|Jira-Ziele/);
  }
});
