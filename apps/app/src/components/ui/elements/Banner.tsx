import s from "./elements.module.css";

/** One sentence across a card or page, at most one action. `quiet` is a normal state, such as the AI being off. */
export function Banner({ tone, action, children }: { tone: "info" | "warn" | "error" | "quiet"; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={s.banner} data-tone={tone} role={tone === "error" ? "alert" : undefined}>
      <span>{children}</span>
      {action ? <span className={s.bannerAction}>{action}</span> : null}
    </div>
  );
}
