// One case's history as the case page tells it ("What happened"): one sentence per event, built from the event's own facts
// (an amount, an approval's answer, a reason). Facts in, one sentence out - nothing here is stored. Pure, so it is tested alone.
// The sentences live by theme in ./timeline.
import type { T } from "@/i18n";
import { actorLabel } from "./actor-label";
import type { CaseEvent } from "./events";
import { APPROVAL_SENTENCES } from "./timeline/approvals";
import { DECISION_SENTENCES } from "./timeline/decision";
import type { TimelineFacts } from "./timeline/say";
import { TALK_SENTENCES } from "./timeline/talk";
import { WAY_SENTENCES } from "./timeline/way";

export type { TimelineFacts } from "./timeline/say";

const SENTENCES = new Map([...WAY_SENTENCES, ...TALK_SENTENCES, ...DECISION_SENTENCES, ...APPROVAL_SENTENCES]);

export function timelineSentence(e: CaseEvent, t: T, facts: TimelineFacts): string {
  const actor = actorLabel(e, facts.labels);
  const tell = SENTENCES.get(e.type);
  return tell ? tell({ e, p: e.payload, actor, t, facts }) : actor + " · " + e.type;
}
