"use client";
// Collaboration across departments, three windows: the map (a mind map of the selection above the
// org tree, with the people on the same project joined up and a marker where it is waiting), the
// project window and the people window. Each window has its own search / sort / filter and pages. Click a project or a person; the
// window you clicked in grows to show the detail, like the ideas page.
// State in useCollaboration, what to draw in collabModel / collabMap, the windows in Collab*Card.
import { useDemo } from "@/components/dashboard/DemoProvider";
import { PageHeader } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import styles from "./CollaborationView.module.css";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { CollabMapCard } from "./CollabMapCard";
import { collabModel } from "./collabModel";
import { CollabPeopleCard } from "./CollabPeopleCard";
import { CollabProjectsCard } from "./CollabProjectsCard";
import { useCollaboration } from "./useCollaboration";

export function CollaborationView({ initialId }: { initialId?: string }) {
  const ctx = useDemo();
  const t = useT();
  const s = useCollaboration(initialId);
  if (!ctx.ready) return <PageSkeleton kind="list" />;
  const m = collabModel(ctx, t, s);

  return (
    <div className={`${styles.page} ${styles.enter}`}>
      {!m.projectMode && <PageHeader title={t("dashboard.viewNetworkTitle")} lede={t("dashboard.viewNetworkSub")} />}
      <div className={styles.layout}>
        {/* ── the map: mind map above, org tree below ───────────────────────── */}
        <CollabMapCard m={m} s={s} />

        {/* ── right: the project window, then the people window ─────────────── */}
        <div className={styles.side}>
          <div className={styles.win} data-expanded={m.st ? "true" : undefined}>
            <CollabProjectsCard m={m} s={s} />
          </div>

          <div className={styles.win} data-expanded={m.sp ? "true" : undefined}>
            <CollabPeopleCard m={m} s={s} />
          </div>
        </div>
      </div>
    </div>
  );
}
