import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRows } from "./SkeletonRows";
import { n } from "./skeletonRange";
import styles from "./PageSkeleton.module.css";

// The Feed and the lists behind it: the filter pills, one list.
export function SkeletonDashboard() {
  return (
    <>
      <div className={styles.chips}>
        {n(4).map((i) => <Skeleton key={i} w={i === 0 ? 56 : 84} h={30} r="pill" />)}
      </div>
      <div className={styles.list}>
        <SkeletonRows count={6} avatar chips={2} />
      </div>
    </>
  );
}
