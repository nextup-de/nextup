// A building block pages compose inside the auth card: a row of numbers with their labels.
import styles from "./AuthShell.module.css";

export function AuthStats({ items }: { items: [string, string][] }) {
  return (
    <div className={styles.stats}>
      {items.map(([v, l]) => (
        <div key={l}><span className="nh-mono">{v}</span><small>{l}</small></div>
      ))}
    </div>
  );
}
