"use server";
// The Development tool's facts for a project (plan DEV). A stand-in: DEV-E2 reads GitHub here. It answers the final DevAnswer shape.
import type { DevAnswer } from "@/features/github/types";

export async function projectDevAction(projectId: string): Promise<DevAnswer> {
  void projectId;
  return { state: "not-configured", reason: "connector" };
}
