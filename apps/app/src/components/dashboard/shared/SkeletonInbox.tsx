import { SkeletonCard } from "./SkeletonCard";

// The inbox: one card per ask, each row a title and one fact.
export function SkeletonInbox() {
  return (
    <>
      <SkeletonCard rows={4} chips={2} />
      <SkeletonCard rows={1} chips={0} />
    </>
  );
}
