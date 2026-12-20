import { Skeleton } from "@/components/ui/Skeleton";
import { n } from "./skeletonRange";
import styles from "./PageSkeleton.module.css";

// One idea: who, the title, the text and the lines that open; beside it the viewer's move.
export function SkeletonDetail() {
  return (
    <div className={`${styles.split} ${styles.wide}`}>
      <div className={styles.card}>
        <div className={styles.fields}>
          <div className={styles.who}>
            <Skeleton w={28} h={28} r="circle" />
            <Skeleton w={150} h={12} />
          </div>
          <Skeleton w="70%" h={24} />
          <Skeleton w="96%" h={13} />
          <Skeleton w="62%" h={13} />
        </div>
        {n(3).map((i) => (
          <div key={i} className={styles.line}>
            <Skeleton w={80 + ((i * 29) % 50)} h={14} />
          </div>
        ))}
      </div>
      <div className={styles.card}>
        <div className={styles.fields}>
          <Skeleton w={90} h={15} />
          <Skeleton w="100%" h={36} r="md" />
          <div className={styles.pair}>
            <Skeleton w="100%" h={32} r="md" />
            <Skeleton w="100%" h={32} r="md" />
          </div>
        </div>
      </div>
    </div>
  );
}
