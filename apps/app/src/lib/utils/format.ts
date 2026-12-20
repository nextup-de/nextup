// Small formatting helpers shared by features and components. Pure.
import type { Dept } from "@/features/demo/types";

// 1234 -> "1,234"
export const fmt = (n: number | string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** An anonymous handle ("Anonymous #12") rather than a person's name. */
export const isHandle = (name: string) => name.startsWith("Anonymous");

// "T. Vogel" -> "TV"; anonymous handles and "—" -> "?"
export const ini = (name: string | null | undefined) =>
  !name || isHandle(name) || name === "—" ? "?" : name.split(" ").map((w) => w[0]).join("").slice(0, 2);

/** "Anna v. Berg" -> "AV": the first letters of the first two words (spaces and dots part them), upper case. */
export const nameInitials = (name: string) => name.split(/[\s.]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** The initials on a face: "?" for an anonymous handle, else `nameInitials`. */
export const faceInitials = (name: string) => (isHandle(name) ? "?" : nameInitials(name));

/** `part` of `whole` as a whole percent; null when there is no whole. */
export const percentOf = (part: number, whole: number): number | null => (whole === 0 ? null : Math.round((part / whole) * 100));

export const deptName = (depts: readonly Dept[], id: string) => depts.find((d) => d.id === id)?.name ?? id;

// "1 team" / "3 teams"
export const plural = (n: number, one: string, many = one + "s") => n + " " + (n === 1 ? one : many);
