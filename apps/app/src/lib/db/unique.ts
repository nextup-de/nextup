/** Did a write fail because a row with the same unique key is already there (Prisma's P2002)? */
export const isUniqueClash = (err: unknown): boolean =>
  typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
