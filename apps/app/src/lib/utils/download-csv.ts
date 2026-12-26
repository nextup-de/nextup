// Hands a CSV text to the browser as a file to save. Browser only.

/** The mark Excel needs at the start of the file to read it as UTF-8. */
const BOM = "\uFEFF";

export function downloadCsv(name: string, body: string): void {
  const url = URL.createObjectURL(new Blob([BOM + body], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
