"use client";
import { useT } from "@/i18n/client";
import type { ReducedCase } from "@/features/cases/reducer";
import s from "./Overview.module.css";

/**
 * The band on top of an idea that is closed without a project (DESIGN_RULES §9, one status, one carrier): withdrawn or declined. An open idea
 * needs no band (its steps and "Your move" say where it stands), and one said yes to links to its project from "Your move".
 */
export function IdeaClosed({ c }: { c: ReducedCase }) {
  const t = useT();
  const declined = c.decided !== null && !(c.decided.answer === "yes" && c.decided.projectId);
  if (!c.withdrawn && !declined) return null;
  return (
    <div className={s.kind} data-kind={c.kind === "problem" ? "problem" : "idea"} data-state={c.withdrawn ? "withdrawn" : "declined"}>
      <span className={s.kindText}>{t(c.withdrawn ? "team.ideaKindWithdrawn" : "team.ideaKindDeclined")}</span>
    </div>
  );
}
