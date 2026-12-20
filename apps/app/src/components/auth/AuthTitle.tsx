// A building block pages compose inside the auth card: the step, the title and one line under it.
import styles from "./AuthShell.module.css";

export function AuthTitle({ step, title, sub }: { step?: string; title: string; sub?: string }) {
  return (
    <>
      {step && <p className="nh-eyebrow">{step}</p>}
      <h1 className={styles.title}>{title}</h1>
      {sub && <p className={styles.sub}>{sub}</p>}
    </>
  );
}
