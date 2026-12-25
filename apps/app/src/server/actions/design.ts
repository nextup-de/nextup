"use server";
// Dev panel → Design → "Set as default": writes the dot-grid values into
// src/config/design-defaults.json, the default every device gets once it is committed and deployed.
// Local dev server only - a deployed build has no source tree to write to.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { normalizeDots, type Dots } from "@/features/design/dots";
import { z } from "zod";
import { badInput, parseInput, type BadInput } from "./input";
import { type ActionResult, fail, ok } from "@/lib/action-result";

// normalizeDots() judges each value; here only that they come as one plain object.
const DotsInput = z.tuple([z.record(z.string(), z.unknown())]);

export async function saveDesignDefaultsAction(input: Dots): Promise<ActionResult<null, string> | BadInput> {
  if (!parseInput(DotsInput, [input])) return badInput();
  if (process.env.NODE_ENV !== "development") return fail("Defaults can only be set on the local dev server.");
  const dots = normalizeDots(input);
  await writeFile(join(process.cwd(), "src", "config", "design-defaults.json"), JSON.stringify(dots, null, 2) + "\n");
  return ok();
}
