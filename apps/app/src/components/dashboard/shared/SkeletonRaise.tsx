import { Skeleton } from "@/components/ui/Skeleton";
import styles from "./PageSkeleton.module.css";

// Team member: one title and one box.
// Raise (components/ideas/Raise.tsx): the greeting and the box (idea/problem switch + one line, Attach/Affected + send).
export function SkeletonRaise() {
  return (
    <>
      <Skeleton w={360} h={42} r="md" className={styles.raiseTitle} />
      <div className={styles.raiseBox}>
        <div className={styles.raiseLine}>
          <Skeleton w={58} h={30} r="pill" />
          <Skeleton w="55%" h={16} />
        </div>
        <div className={styles.raiseFoot}>
          <div className={styles.chips}>
            <Skeleton w={78} h={32} r="pill" />
            <Skeleton w={92} h={32} r="pill" />
          </div>
          <Skeleton w={36} h={36} r="circle" />
        </div>
      </div>
    </>
  );
}
