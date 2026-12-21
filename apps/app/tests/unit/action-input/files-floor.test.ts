// Every server action refuses input of the wrong shape with `badInput()`, before it reads the session or the
// database (server/actions/input.ts). One case per action file: the files, folder picker, floor and privacy actions.
// The files and floor actions that answer with their own shape return the refusal they already gave.
import { describe, expect, it, vi } from "vitest";
import { createT } from "@/i18n";
import { floorRaiseAction, floorSignInAction, floorSignOutAction } from "@/server/actions/floor";
import { pairDeviceAction } from "@/server/actions/floor-pair";
import { floorReplyAction, floorStatusAction } from "@/server/actions/floor-status";
import { childFoldersAction, searchFoldersAction } from "@/server/actions/folder-picker";
import { ideaFolderAction } from "@/server/actions/idea-files";
import {
  ideaCancelUploadAction, ideaStartUploadAction, ideaUploadAccessAction, ideaUploadChunkAction, ideaUploadSmallAction,
} from "@/server/actions/idea-files-upload";
import { BAD_INPUT } from "@/server/actions/input";
import { listExportsAction, markExportDelivered, requestExport } from "@/server/actions/privacy-export";
import { pseudonymisePerson } from "@/server/actions/privacy-person";
import { projectAttachmentsAction } from "@/server/actions/project-attachments";
import { fileVersionsAction, projectFolderAction } from "@/server/actions/project-files";
import { deleteFileAction } from "@/server/actions/project-files-remove";
import {
  cancelUploadAction, startUploadAction, uploadAccessAction, uploadChunkAction, uploadSmallAction,
} from "@/server/actions/project-files-upload";

// The privacy exports refuse with a sentence in the request's language; outside a request the test names it.
vi.mock("@/i18n/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/i18n/server")>()), getLocale: async () => "en" }));

const refused = { ok: false, error: BAD_INPUT };
const said = { ok: false, error: createT("en")("errors.badInput") };
const noAccess = { state: "no-access" };
// What a hand-made call can send that the screens never do.
const notText = 42 as unknown as string;
const notForm = { slug: "acme" } as unknown as FormData;
/** A form whose text field carries a file instead. */
const fileIn = (name: string) => {
  const form = new FormData();
  form.set(name, new Blob(["x"]));
  return form;
};

describe("files, floor and privacy actions refuse input of the wrong shape", () => {
  it("idea-files-upload", async () => {
    expect(await ideaUploadAccessAction(notText)).toEqual(noAccess);
    expect(await ideaUploadSmallAction("c_1", "", notForm)).toEqual(noAccess);
    expect(await ideaUploadSmallAction("c_1", "", fileIn("name"))).toEqual(noAccess);
    expect(await ideaStartUploadAction("c_1", notText, "a.txt")).toEqual(noAccess);
    expect(await ideaUploadChunkAction("c_1", fileIn("uploadUrl"))).toEqual(noAccess);
    expect(await ideaCancelUploadAction("c_1", notText)).toBeUndefined();
  });
  it("idea-files", async () => {
    expect(await ideaFolderAction("c_1", "", 7 as unknown as string)).toEqual(noAccess);
  });
  it("project-attachments", async () => {
    expect(await projectAttachmentsAction(notText)).toEqual(noAccess);
  });
  it("project-files-remove", async () => {
    expect(await deleteFileAction("p1", notText)).toEqual(noAccess);
  });
  it("project-files-upload", async () => {
    expect(await uploadAccessAction(notText)).toEqual(noAccess);
    expect(await uploadSmallAction("p1", "", notForm)).toEqual(noAccess);
    expect(await startUploadAction("p1", "", notText)).toEqual(noAccess);
    expect(await uploadChunkAction("p1", fileIn("start"))).toEqual(noAccess);
    expect(await (cancelUploadAction as (projectId: string) => Promise<void>)("p1")).toBeUndefined();
  });
  it("project-files", async () => {
    expect(await projectFolderAction(notText, "")).toEqual(noAccess);
    expect(await fileVersionsAction("p1", notText)).toEqual(noAccess);
  });
  it("floor-pair", async () => {
    expect(await pairDeviceAction("acme", notText)).toEqual(refused);
  });
  it("floor-status", async () => {
    expect(await floorStatusAction("acme", notText)).toEqual(refused);
    expect(await floorReplyAction("acme", "12345678", notText)).toEqual(refused);
  });
  it("floor", async () => {
    const raise = { area: "l3", kind: "problem", title: "Oil", body: notText, nonce: "abcdefgh" };
    expect(await floorRaiseAction("acme", raise)).toEqual({ ok: false, reason: "unknown" });
    expect(await floorSignInAction("acme", notText)).toEqual({ ok: false, reason: "unavailable" });
    expect(await floorSignOutAction(notText)).toBeUndefined();
  });
  it("folder-picker", async () => {
    expect(await searchFoldersAction(notText)).toEqual({ state: "ok", folders: [] });
    expect(await childFoldersAction("b!drive", notText)).toEqual(noAccess);
  });
  it("privacy-export", async () => {
    expect(await requestExport("acme", { kind: "company", deliverTo: "admin", subjectUserId: notText })).toEqual(said);
    expect(await listExportsAction(notText)).toBeNull();
    expect(await markExportDelivered("acme", "e1", notText)).toEqual(said);
  });
  it("privacy-person", async () => {
    expect(await pseudonymisePerson("acme", "u1", notText)).toEqual(refused);
  });
});
