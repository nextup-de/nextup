// A building block pages compose inside the auth card: the title and one line under it.
import styles from "./AuthShell.module.css";

export function AuthTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <>
      <h1 className={styles.title}>{title}</h1>
      {sub && <p className={styles.sub}>{sub}</p>}
    </>
  );
}
