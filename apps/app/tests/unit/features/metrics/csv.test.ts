import { expect, it } from "vitest";
import { csvField } from "@/features/metrics/csv";

it("csvField defuses a cell a spreadsheet would run as a formula, and quotes separators, quotes and line breaks", () => {
  for (const start of ["=", "+", "-", "@"]) expect(csvField(`${start}1`)).toBe(`'${start}1`);
  expect(csvField('=HYPERLINK("x";"y")')).toBe('"\'=HYPERLINK(""x"";""y"")"');
  expect(csvField("a;b")).toBe('"a;b"');
  expect(csvField("a\nb")).toBe('"a\nb"');
  expect(csvField("Line 3")).toBe("Line 3");
});
