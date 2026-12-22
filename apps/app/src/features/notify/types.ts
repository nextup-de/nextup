// A message a planner decided to send, as the outbox stores it (lib/db/outbox.ts).
import type { Prisma } from "@prisma/client";

/** Every column a planner sets. The rest (attempt, nextAt, sentAt) is the delivery's. */
export type OutboxDraft = {
  channel: string;
  key: string;
  recipientUserId: string | null;
  address: string | null;
  template: string;
  locale: string;
  subject: string;
  text: string;
  link: string | null;
  data: Prisma.InputJsonValue;
  status: "pending" | "skipped" | "failed";
  lastError: string | null;
};
