// What the row menu offers, and where a deleted file goes. Pure.
import type { FileRow } from "./items";

export type MenuItem = "open" | "openInBrowser" | "download" | "copyLink" | "linkToStep" | "history" | "rename" | "move" | "delete";

/**
 * The items of the ⋮ menu. A folder has no download or history. Rename and Move leave NextUp for SharePoint. Delete
 * shows only to people who may append project.linked (`editor`); a read-only grant is told at the press, not hidden here.
 */
export function rowMenuItems(row: Pick<FileRow, "isFolder">, o: { editor: boolean }): MenuItem[] {
  const items: MenuItem[] = ["open", "openInBrowser"];
  if (!row.isFolder) items.push("download");
  items.push("copyLink");
  if (!row.isFolder && o.editor) items.push("linkToStep");
  if (!row.isFolder) items.push("history");
  items.push("rename", "move");
  if (o.editor) items.push("delete");
  return items;
}

/** Graph moves a deleted item to the site's recycle bin: `https://t.sharepoint.com/sites/x/...` -> its RecycleBin page. */
export function recycleBinUrl(folderUrl: string): string | null {
  try {
    const url = new URL(folderUrl);
    const [kind, site] = url.pathname.split("/").filter(Boolean);
    const base = kind === "sites" || kind === "teams" ? `${url.origin}/${kind}/${site}` : url.origin;
    return `${base}/_layouts/15/RecycleBin.aspx`;
  } catch { return null; }
}
