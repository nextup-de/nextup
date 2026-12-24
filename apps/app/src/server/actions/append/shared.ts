// What the per-area hooks of the append action share: their types and the refusal, nothing that imports the database.
import type { EventPayload } from "@/features/cases/events";
import type { AppEventType } from "@/features/cases/persist";
import type { State } from "@/features/cases/reducer";
import type { Seed } from "@/features/company/types";
import { translate, type Locale } from "@/i18n";
import type { Tx } from "@/lib/db/integrations";

/** What appendEventAction knows when it reaches the hooks: the viewer, the event as sent, and the state it is appended to. */
export type AppendCtx = {
  companyId: string;
  viewer: { userId: string; role: string };
  type: AppEventType;
  target: string | null;
  payload: EventPayload;
  state: State;
  seed: Seed;
  locale: Locale;
};

/** The second case an event rests on: it is locked with the event's own, and `refusal` asks again, under the locks, what the two cases' logs do not tell. */
export type SecondCase = { id: string; refusal: (tx: Tx) => Promise<string | null> };

/** A hook either hands the (possibly stamped) payload on or refuses the event with its message. */
export type AppendHook = { ok: true; payload: EventPayload; second?: SecondCase } | { ok: false; error: string };

export const refuse = (c: AppendCtx, key: Parameters<typeof translate>[1]): AppendHook => ({ ok: false, error: translate(c.locale, key) });
