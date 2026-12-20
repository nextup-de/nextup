import s from "./elements.module.css";

/** A white card. `name` tells two cards on one page apart in a test. */
export function SectionCard({ title, hint, action, name, children }: {
  title?: string; hint?: string; action?: React.ReactNode; name?: string; children?: React.ReactNode;
}) {
  return (
    <section className={s.card} data-testid="section-card" data-name={name}>
      {title || action ? (
        <div className={s.cardHead}>
          <div className={s.cardTitleBox}>
            {title ? <h2 className={s.cardTitle}>{title}</h2> : null}
            {hint ? <p className={s.cardHint}>{hint}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
