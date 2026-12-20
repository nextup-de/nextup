"use client";
import { Pill, type Tone } from "@/components/dashboard/shared/primitives";
import type { VerdictWord } from "@/features/projects/types";
import { verdictWord } from "@/features/projects/views";
import { useLocale } from "@/i18n/client";

// A verdict is a word in one grey badge: never green, never red (the late number is the only red).
const VERDICT_TONE: Record<VerdictWord, Tone> = { better: "soft", same: "soft", worse: "soft", "not measured": "ghost" };

export function VerdictChip({ verdict }: { verdict: VerdictWord | null }) {
  const locale = useLocale();
  if (!verdict) return null;
  return <Pill tone={VERDICT_TONE[verdict]}>{verdictWord(verdict, locale)}</Pill>;
}
