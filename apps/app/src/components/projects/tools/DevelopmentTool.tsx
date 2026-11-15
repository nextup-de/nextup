"use client";
import { useT } from "@/i18n/client";
import type { ToolProps } from "./types";

// A stand-in until plan DEV (DEV-E1) puts the real Development tool here.
export function DevelopmentTool(_props: ToolProps) {
  const t = useT();
  return <p>{t("projectDev.standIn")}</p>;
}
