import c from "./Connectors.module.css";

/** A label column and a field column inside a card. */
export function Row({ id, label, hint, children }: { id?: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className={c.row}>
      {id ? <label className={c.label} htmlFor={id}>{label}</label> : <span className={c.label}>{label}</span>}
      <div className={c.field}>
        {children}
        {hint ? <span className={c.hint}>{hint}</span> : null}
      </div>
    </div>
  );
}
