"use client";
// The pieces every setup step card shares (Paper: "Pilot 02 · Routing and setup"): the card, the list
// of what was added so far, a labelled field, and how a save runs and reports a refusal. Each has its own file.
import s from "./Setup.module.css";

/** `action` sits top right of the card, such as the button that opens the add drawer. */
export function StepCard({ title, text, action, children }: { title: string; text: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={s.card}>
      <div className={s.cardHead}>
        <div className={s.cardHeadText}>
          <h2 className={s.cardTitle}>{title}</h2>
          <p className={s.cardText}>{text}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
