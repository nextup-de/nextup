"use client";
// The raise page's start: the greeting (by the hour) and the question, then the composer at the optical centre.
// After send the chat opens, and the evaluation (`Evaluating`, Evaluating.tsx) plays there under the first message. Props in.
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import s from "./Raise.module.css";

// The hour in Berlin (where every time in the app is told) picks the greeting.
const HELLO: [until: number, key: MessageKey][] = [[5, "ideas.startHelloEvening"], [11, "ideas.startHelloMorning"], [18, "ideas.startHelloDay"], [24, "ideas.startHelloEvening"]];
export const helloKey = (now: Date): MessageKey => {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(now));
  return HELLO.find(([until]) => hour < until)![1];
};

export function RaiseStart({ name, now, composer }: {
  name: string;
  now: Date;
  composer: React.ReactNode;
}) {
  const t = useT();
  return (
    <div className={s.start}>
      <h1 className={s.h1}>
        <span className={s.h1Hello} suppressHydrationWarning>{t(helloKey(now), { name })}</span>
        <span className={s.h1Ask}>{t("ideas.startAsk")}</span>
      </h1>
      {composer}
      <div className={s.below} />
    </div>
  );
}
