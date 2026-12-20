import { avatarTone } from "@/lib/avatar";
import { nameInitials } from "@/lib/utils/format";
import s from "./elements.module.css";

/** A person's initials in their own tint, the same on every page. Anonymous people and nobody stay grey. */
export function PersonFace({ name, size }: { name: string; size?: "sm" }) {
  const tone = avatarTone(name);
  return <span className={s.face} data-size={size} data-avatar={tone} data-person-face="" aria-hidden="true">{tone ? nameInitials(name) : "?"}</span>;
}
