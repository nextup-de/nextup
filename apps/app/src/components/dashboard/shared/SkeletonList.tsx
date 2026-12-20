import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonCard } from "./SkeletonCard";
import styles from "./PageSkeleton.module.css";

// The quiet pages (DESIGN_RULES §9) draw no page title and no strip of numbers, so neither does their skeleton.

// Projects, a project, Collaboration, Progress, Mine: one row of filters and one card of rows.
export function SkeletonList() {
  return (
    <>
      <div className={styles.chips}>
        <Skeleton w={56} h={30} r="pill" />
        <Skeleton w={92} h={30} r="pill" />
      </div>
      <SkeletonCard rows={5} title={false} chips={2} />
    </>
  );
}
