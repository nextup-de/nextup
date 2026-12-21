// A person in the support access settings: face and name; nothing without a name.
import { PersonFace } from "@/components/ui/elements";
import styles from "./SupportAccess.module.css";

export function SupportPerson({ name }: { name: string | null }) {
  return name ? <span className={styles.person}><PersonFace name={name} size="sm" />{name}</span> : null;
}
