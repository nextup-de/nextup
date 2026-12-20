import { Skeleton } from "@/components/ui/Skeleton";
import { n } from "./skeletonRange";
import styles from "./PageSkeleton.module.css";

/** Rows of a list: a title, one fact under it, and a chip on some. */
export function SkeletonRows({ count, avatar, chips = 1 }: { count: number; avatar?: boolean; chips?: number }) {
  return n(count).map((i) => (
    <div key={i} className={styles.row}>
      {avatar && <Skeleton w={28} h={28} r="circle" />}
      <div className={styles.rowBody}>
        <Skeleton w={`${52 + ((i * 17) % 30)}%`} h={14} />
        <Skeleton w={`${18 + ((i * 11) % 14)}%`} h={11} />
      </div>
      {i < chips && <Skeleton w={56} h={20} r="pill" />}
    </div>
  ));
}
