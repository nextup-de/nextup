import { Skeleton } from "@/components/ui/Skeleton";
import { n } from "./skeletonRange";
import styles from "./PageSkeleton.module.css";

/** Lines that open (Fold): a name on the left, one short fact on the right. */
export function SkeletonLines({ count }: { count: number }) {
  return (
    <div className={styles.card}>
      {n(count).map((i) => (
        <div key={i} className={styles.line}>
          <Skeleton w={90 + ((i * 23) % 60)} h={14} />
          <Skeleton w={64} h={11} />
        </div>
      ))}
    </div>
  );
}
