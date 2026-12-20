import { Skeleton } from "@/components/ui/Skeleton";
import { n } from "./skeletonRange";
import styles from "./PageSkeleton.module.css";

// Settings: a title and a form.
export function SkeletonSettings() {
  return (
    <>
      <div className={styles.headText}>
        <Skeleton w={220} h={24} />
        <Skeleton w={340} h={12} />
      </div>
      <div className={styles.card}>
        <div className={styles.fields}>
          {n(4).map((i) => (
            <div key={i} className={styles.field}>
              <Skeleton w={120} h={12} />
              <Skeleton w="100%" h={40} r="md" />
            </div>
          ))}
          <Skeleton w={120} h={38} r="md" />
        </div>
      </div>
    </>
  );
}
