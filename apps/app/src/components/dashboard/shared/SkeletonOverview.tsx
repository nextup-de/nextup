import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonLines } from "./SkeletonLines";
import { n } from "./skeletonRange";
import styles from "./PageSkeleton.module.css";

// The Dashboard: one row of controls, the tiles, then the lines that open.
export function SkeletonOverview() {
  return (
    <>
      <div className={styles.chips}>
        <Skeleton w={84} h={30} r="pill" />
        <Skeleton w={104} h={30} r="pill" />
        <Skeleton w={88} h={30} r="pill" />
      </div>
      <div className={styles.tiles}>
        {n(5).map((i) => (
          <div key={i} className={styles.tile}>
            <Skeleton w="70%" h={12} />
            <Skeleton w={64} h={26} />
          </div>
        ))}
      </div>
      <SkeletonLines count={2} />
    </>
  );
}
