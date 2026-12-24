import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRows } from "./SkeletonRows";
import styles from "./PageSkeleton.module.css";

/** A card of skeleton rows (SkeletonRows), with or without a title. */
export function SkeletonCard({ rows, title = true, chips }: { rows: number; title?: boolean; chips?: number }) {
  return (
    <div className={styles.card}>
      {title && (
        <div className={styles.cardTitle}>
          <Skeleton w={120} h={15} />
          <Skeleton w={16} h={12} />
        </div>
      )}
      <SkeletonRows count={rows} chips={chips} />
    </div>
  );
}
