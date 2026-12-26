"use client";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/components/workspace/contexts";
import { IdeaDetail } from "@/components/dashboard/leader/IdeaDetail";
import { FeedCard } from "@/components/cases/FeedCard";
import { HistoryCard } from "@/components/cases/HistoryCard";
import { IdeaSide } from "@/components/cases/IdeaSide";
import { IdeaSteps } from "@/components/cases/IdeaSteps";
import type { ReducedCase } from "@/features/cases/reducer";
import type { inboxWalk } from "@/features/inbox/walk";
import { useT } from "@/i18n/client";
import type { useOpenItem } from "@/components/cases/useOpenItem";
import styles from "./InboxPage.module.css";

type Props = {
  walk: ReturnType<typeof inboxWalk>;
  cid: string;
  detail: NonNullable<ReturnType<typeof useOpenItem>>;
  openCase: ReducedCase | undefined;
  pick: (id: string) => void;
  onClose: () => void;
};

/** On a phone the item is the page: the same detail in one column, "Your move" on top; its close goes back to the list. */
export function InboxPhone({ walk, cid, detail, openCase, pick, onClose }: Props) {
  const t = useT();
  const router = useRouter();
  const { href } = useWorkspace();
  // Paper "Phone · Inbox idea": a bar on top - back to the Inbox, where this idea stands among those to review, and up and down to the next.
  const at = walk.findIndex((w) => w.id === cid);
  const go = (w: (typeof walk)[number] | undefined) => { if (w) { if (w.inPlace) pick(w.id); else router.push(href(w.href)); } };
  return (
    <div className={styles.page}>
      <nav className={styles.phoneHead} aria-label={t("inbox.phoneWalk")} data-testid="inbox-phone-head">
        <button type="button" className={styles.phoneBack} onClick={onClose}><span aria-hidden="true">‹</span>{t("inbox.title")}</button>
        {at >= 0 && <span className={styles.phoneAt}>{t("inbox.phoneAt", { i: at + 1, n: walk.length })}</span>}
        <span className={styles.phoneArrows}>
          <button type="button" className={styles.phoneArrow} aria-label={t("inbox.phonePrev")} disabled={at <= 0} onClick={() => go(walk[at - 1])} data-testid="inbox-phone-prev">↑</button>
          <button type="button" className={styles.phoneArrow} aria-label={t("inbox.phoneNext")} disabled={at < 0 || at >= walk.length - 1} onClick={() => go(walk[at + 1])} data-testid="inbox-phone-next">↓</button>
        </span>
      </nav>
      <IdeaDetail key={detail.idea.id} {...detail} steps={openCase ? <IdeaSteps c={openCase} /> : undefined} side={openCase ? <IdeaSide c={openCase} /> : undefined}
        phoneTabs={openCase ? { feed: <FeedCard c={openCase} flat />, history: <HistoryCard c={openCase} flat /> } : undefined} />
    </div>
  );
}
