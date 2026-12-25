// The shapes of a counted error, shared with the store (lib/db/errors.ts). No imports.

export type ErrorSource = "server" | "client";

/** One error as it is kept: already scrubbed and cut to size. */
export type ErrorEvent = { source: ErrorSource; name: string; message: string; frame: string; route: string; at: number };

/** Every occurrence of one error, counted. `frame` is where it was seen last - shown, never compared. */
export type ErrorGroup = Omit<ErrorEvent, "at"> & { fingerprint: string; count: number; firstSeen: number; lastSeen: number };

/** An ErrorGroup row as the send needs it (prisma/schema/ops.prisma). */
export type StoredErrorGroup = {
  fingerprint: string;
  source: string;
  name: string;
  message: string;
  frame: string;
  route: string;
  count: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  appCommit: string | null;
};
