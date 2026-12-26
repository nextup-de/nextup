"use client";
import { useLook } from "@/components/workspace/contexts";
import { canOpen } from "@/components/workspace/derive";
import { inviteSuggestions, type InviteSuggestion } from "@/features/cases/discussion";
import type { EventLog } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import { affectedOn } from "@/features/cases/selectors";
import { isVeiled } from "@/features/cases/veil/id";
import { closest } from "@/features/evaluate";

// Who said it affects them: label and user id from the log.
const affectedPeople = (log: EventLog, c: ReducedCase) => affectedOn(log, c.id).map((a) => ({ userId: a.userId, name: a.name }));

// Whom the sheet suggests for a case: the route, the people behind it, the department head, close ideas.
export function useSuggestions(c: ReducedCase): InviteSuggestion[] {
  const look = useLook();
  const { S, seed, me } = look;
  const others = S.cases.filter((k) => k.id !== c.id && k.fromUserId !== c.fromUserId && !(isVeiled(k.fromUserId) && k.from === c.from) && canOpen(look, k));
  const close: { fromUserId: string | null; title: string }[] = [];
  let pool = others;
  for (let i = 0; i < 2; i++) { // the two closest by shared words
    const k = closest(c.title + " " + c.body, pool, (x) => x.title + " " + x.body);
    if (!k) break;
    close.push({ fromUserId: k.fromUserId, title: k.title });
    pool = pool.filter((x) => x.id !== k.id);
  }
  return inviteSuggestions(c, { seats: seed.seats, people: seed.people, affected: affectedPeople(look.log, c), close, me });
}
