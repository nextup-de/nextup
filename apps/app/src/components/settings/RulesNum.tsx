// A number field of the rules form.
import s from "./settings.module.css";

export function Num({ id, tid, value, size = "num", invalid, label }: { id: string; tid: string; value: number | string; size?: "num" | "money"; invalid?: boolean; label?: string }) {
  return (
    <input className={s.input} data-size={size} id={id} name={id} type="number" inputMode="numeric" defaultValue={value}
      aria-invalid={invalid || undefined} aria-label={label} data-testid={`settings-rules-${tid}`} />
  );
}
