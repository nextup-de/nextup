import { afterEach, expect, it, vi } from "vitest";
import { downloadCsv } from "@/lib/utils/download-csv";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("hands the text to the browser under its name, marked as UTF-8 for Excel, and lets go of the address", async () => {
  const link = { href: "", download: "", click: vi.fn() };
  vi.stubGlobal("document", { createElement: vi.fn(() => link) });
  const made = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:1");
  const dropped = vi.spyOn(URL, "revokeObjectURL").mockReturnValue(undefined);

  downloadCsv("units.csv", "Einheit;Zeit\nMontage;3");

  expect(link).toMatchObject({ href: "blob:1", download: "units.csv" });
  expect(link.click).toHaveBeenCalledTimes(1);
  expect(dropped).toHaveBeenCalledWith("blob:1");
  const blob = made.mock.calls[0][0] as Blob;
  expect(blob.type).toBe("text/csv;charset=utf-8");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(new TextDecoder().decode(bytes)).toBe("Einheit;Zeit\nMontage;3");
});
