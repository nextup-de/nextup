// The way of a case through the company: raised, read, handed on, tied to another case, built and shipped.
import { byClock } from "@/features/clock/actor";
import type { MessageKey } from "@/i18n";
import { paren, quote, why, type Sentence } from "./say";

// The clock is no person (DESIGN_RULES §5, employee words): its hand-over says why in plain words, never "system:clock" or
// its reason's code. A desk nobody holds has its own sentence (evHandedVacant).
function clockHanded(reason: unknown): MessageKey {
  if (reason === "escalation" || reason === "deadline") return "dashboard.evHandedLate";
  if (reason === "away") return "dashboard.evHandedAway";
  return reason === "overflow" ? "dashboard.evHandedFull" : "dashboard.evHandedByClock";
}

const revised: Sentence = ({ p, t, actor }) =>
  t("dashboard.evRevised", { actor }) + (typeof p.overall === "number" ? " " + t("dashboard.evScore", { n: p.overall }) : "");

const handed: Sentence = ({ e, p, t, actor }) => {
  const to = p.to ?? "";
  if (p.why === "vacant") return t("dashboard.evHandedVacant", { to });
  if (byClock(e)) return t(clockHanded(p.why), { to });
  return t("dashboard.evHanded", { actor, to }) + why(t, p.why);
};

const building: Sentence = ({ p, t, actor }) => {
  const expected = p.expected ? " " + t("dashboard.evExpected", { x: p.expected }) : "";
  return t("dashboard.evBuilding", { actor }) + expected + (p.days ? t("dashboard.evDaysSuffix", { n: p.days }) : "");
};

// The other case's title only when the viewer may open it; a stripped or hidden target reads as "another one".
const merged: Sentence = ({ p, t, actor, facts }) => {
  const title = facts.other(p.into)?.title;
  return (title ? t("loopCase.evMergedInto", { actor, title }) : t("loopCase.evMerged", { actor })) + quote(t, p.note);
};
const linked: Sentence = ({ p, t, actor, facts }) => {
  const title = facts.other(p.to)?.title;
  return title ? t("loopCase.evLinked", { actor, title }) : t("loopCase.evLinkedOther", { actor });
};

export const WAY_SENTENCES: [string, Sentence][] = [
  ["case.raised", ({ t, actor }) => t("dashboard.evRaised", { actor })],
  ["case.read", ({ t, actor }) => t("dashboard.evRead", { actor })],
  ["case.revised", revised],
  ["case.handed", handed],
  ["case.building", building],
  ["case.shipped", ({ p, t, actor }) => t("dashboard.evShipped", { actor, outcome: p.outcome ?? "" }) + paren(t, p.outcomeNote)],
  ["case.affected", ({ p, t, actor }) => t("dashboard.evAffected", { actor }) + why(t, p.why)],
  ["case.unaffected", ({ t, actor }) => t("dashboard.evUnaffected", { actor })],
  ["case.merged", merged],
  ["case.linked", linked],
];
