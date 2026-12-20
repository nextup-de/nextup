import styles from "./IdeaDetail.module.css";

// Superscript citation numbers pointing at a sources list.
export function Cites({ ns, to }: { ns: number[]; to: string }) {
  if (!ns.length) return null;
  return <>{ns.map((n) => <a key={n} href={"#" + to} className={styles.cite}>{n}</a>)}</>;
}
