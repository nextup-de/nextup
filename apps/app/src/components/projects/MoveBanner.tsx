"use client";
import Link from "next/link";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { Banner } from "@/components/ui/elements";
import { holdsRole } from "@/features/auth/identity";
import { nextMove } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import { moveLabel } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { useRights } from "./parts";
import styles from "./Projects.module.css";

/** The viewer's next move on the project as one line, or nothing; `overviewId` links it to that page, where its button is. */
export function MoveBanner({ p, overviewId = null }: { p: ReducedProject; overviewId?: string | null }) {
  const { S, href } = useWorkspace();
  const { actorUserId, me } = useViewer();
  const r = useRights(p);
  const t = useT();
  const locale = useLocale();
  const move = nextMove(p, S.day);
  // The lead's own move (a manager may act as lead too, but it is not on their desk), or a reward a manager records.
  const mine = move !== null && (move === "reward" ? r.reward : actorUserId !== null && p.leadUserId === actorUserId);
  const escalatedToMe = holdsRole(me, p.escalated?.toRoleId ?? null);
  if ((!mine && !escalatedToMe) || !move) return null;
  return <div role="status"><Banner tone="info">
    <span className={styles.yourMoveLabel}>{escalatedToMe && !mine ? t("projects.movedToYou") : t("projects.yourMove")}</span>{" "}
    {escalatedToMe && !mine ? (p.escalated?.what === "start" ? t("projects.lateStartOnDesk") : t("projects.lateMeasureOnDesk"))
      : overviewId ? <Link href={href(`/projects/${p.id}?page=${overviewId}`)} className={styles.link}>{moveLabel(move, locale)} →</Link>
        : moveLabel(move, locale)}
  </Banner></div>;
}
