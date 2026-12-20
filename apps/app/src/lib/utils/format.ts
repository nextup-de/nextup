// Small formatting helpers shared by features and components. Pure.
import type { Dept } from "@/features/demo/types";

// "T. Vogel" -> "TV"; anonymous handles and "—" -> "?"
export const ini = (name: string | null | undefined) =>
  !name || name.startsWith("Anonymous") || name === "—" ? "?" : name.split(" ").map((w) => w[0]).join("").slice(0, 2);

export const deptName = (depts: readonly Dept[], id: string) => depts.find((d) => d.id === id)?.name ?? id;
