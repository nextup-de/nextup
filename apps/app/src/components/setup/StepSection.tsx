"use client";
import s from "./Setup.module.css";

/** A card of its own below the step's card, such as the vacant seats. */
export function StepSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{title}</h2>
      {children}
    </section>
  );
}
