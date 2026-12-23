// What the inbox is read from, in one place: the inbox page and the walk beside an idea's page list the same items.
import type { Look } from "@/components/workspace/types";
import type { CommentsInboxInput } from "@/features/inbox";
import { agentForInbox } from "@/features/inbox/sources/agent";

export function inboxInputOf(look: Look): CommentsInboxInput & { role: Look["role"] } {
  const { S, me, seed, role, demo, flag, serverMode } = look;
  return {
    state: S, me, seats: seed.seats ?? [], today: S.day, demo, role, flags: { projects: flag("projects"), discussion: flag("discussion") },
    agent: agentForInbox(look.log, S, { flagOn: flag("agent"), serverMode, demo }),
    events: look.log.events, // the unread comments are read from the log
  };
}
