import { deptTone } from "@/lib/dept-tone";
import s from "./elements.module.css";

/** A department in its own tint, the same on every page. `name` can carry more ("Production, Line 3"). */
export function DeptChip({ name }: { name: string }) {
  return <span className={s.deptChip} data-dept-tone={deptTone(name)}>{name}</span>;
}
