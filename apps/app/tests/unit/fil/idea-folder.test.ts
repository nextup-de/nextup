// An idea's own folder on its Files page (features/files/idea-folder.ts; Kevin, 1 Dec 2026): the share id the server reads, from case.folder.
import { describe, expect, it } from "vitest";
import { folderOf } from "@/features/files/link";
import { ideaShareId } from "@/features/files/idea-folder";
import { ev, raised, stateOf } from "@/features/projects/project-fixture";

const URL = "https://acme.sharepoint.com/sites/ideas/Shared%20Documents/changeover-sheet-and-mes";
const folder = { ...ev("case.folder", "system:files", "c_a", { system: "sharepoint", url: URL }, 1), actorUserId: null };

describe("FIL idea folder", () => {
  it("the share id of the idea's folder; null before the folder job made it; undefined for no such idea", () => {
    expect(ideaShareId(stateOf([raised(), folder], 5), "c_a")).toBe(folderOf(URL));
    expect(ideaShareId(stateOf([raised()], 5), "c_a")).toBeNull();
    expect(ideaShareId(stateOf([raised()], 5), "c_zz")).toBeUndefined();
  });
  it("only the folder job writes the folder: a person's case.folder is not the idea's folder", () => {
    const byPerson = ev("case.folder", "J. Schmidt", "c_a", { system: "sharepoint", url: URL }, 1);
    expect(ideaShareId(stateOf([raised(), byPerson], 5), "c_a")).toBeNull();
  });
});
