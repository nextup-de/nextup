// A building block pages compose inside the auth card: the line at its foot.
import styles from "./AuthShell.module.css";

export function AuthFoot({ children }: { children: React.ReactNode }) {
  return <p className={styles.foot}>{children}</p>;
}
