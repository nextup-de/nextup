import { initialsOf } from "@/components/dashboard/leader/IdeaParts";
import { avatarTone } from "@/lib/avatar";
import s from "./OverviewList.module.css";

export function Face({ name, you, small }: { name: string | null; you: boolean; small?: boolean }) {
  return (
    <span className={s.face} data-you={you ? "true" : undefined} data-small={small ? "true" : undefined} data-avatar={you || !name ? undefined : avatarTone(name)} aria-hidden="true">
      {name ? initialsOf(name) : "?"}
    </span>
  );
}
