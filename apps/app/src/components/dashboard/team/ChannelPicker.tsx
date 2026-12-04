// The platform button left of Send (Paper "Messages · interactions" 1-4; Kevin, 4 Dec 2026): a message stays in NextUp, or also goes to
// the other person in Teams or by mail. A platform the company has not connected is shown but cannot be picked. Slack is not offered
// (no outside request to it is allowed). Props in, JSX out: the choice is the conversation's, kept by its caller.
"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import type { Delivery } from "@/features/notify/delivery";
import s from "./ChannelPicker.module.css";

export type SendVia = "app" | "teams" | "mail";

const Bubble = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.4C3 3.6 3.6 3 4.4 3H11.6C12.4 3 13 3.6 13 4.4V9.6C13 10.4 12.4 11 11.6 11H7L4.4 13V11H4.4C3.6 11 3 10.4 3 9.6Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Mail = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3.5" width="12" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /><path d="M2.5 4.5L8 9l5.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
);
// Microsoft's Teams mark, as in the Paper frame.
const Teams = () => (
  <svg width="16" height="16" viewBox="0 0 2229 2073" aria-hidden="true">
    <path d="M1554.637,777.5h575.713c54.391,0,98.483,44.092,98.483,98.483v524.398c0,199.901-162.051,361.952-361.952,361.952h-1.711c-199.901,0.028-361.975-162-362.004-361.901V828.971C1503.167,800.544,1526.211,777.5,1554.637,777.5z" fill="#5059C9" />
    <circle cx="1943.75" cy="440.583" r="233.25" fill="#5059C9" />
    <circle cx="1218.083" cy="336.917" r="336.917" fill="#7B83EB" />
    <path d="M1667.323,777.5H717.01c-53.743,1.33-96.257,45.931-95.01,99.676v598.105c-7.505,322.519,247.657,590.16,570.167,598.053c322.51-7.893,577.671-275.534,570.167-598.053V877.176C1763.579,823.431,1721.066,778.83,1667.323,777.5z" fill="#7B83EB" />
    <path d="M95.01,466.5h950.312c52.473,0,95.01,42.538,95.01,95.01v950.312c0,52.473-42.538,95.01-95.01,95.01H95.01c-52.473,0-95.01-42.538-95.01-95.01V561.51C0,509.038,42.538,466.5,95.01,466.5z" fill="#4B53BC" />
    <path d="M820.211,828.193H630.241v517.297H509.211V828.193H320.123V727.844h500.088V828.193z" fill="#FFFFFF" />
  </svg>
);
const Caret = () => <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 6l2.5-2.5L7.5 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
const Check = () => <svg width="14" height="14" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5.2l2 2 4-4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

const OPTIONS: { id: SendVia; icon: () => React.ReactNode; name: MessageKey; sub: MessageKey; short: MessageKey }[] = [
  { id: "app", icon: () => <Bubble size={14} />, name: "team.viaApp", sub: "team.viaAppSub", short: "team.viaApp" },
  { id: "teams", icon: Teams, name: "team.viaTeamsName", sub: "team.viaTeamsSub", short: "team.viaTeamsShort" },
  { id: "mail", icon: Mail, name: "team.viaMail", sub: "team.viaMailSub", short: "team.viaMail" },
];

/** One line under a message the writer also sent by Teams or mail (Paper "Messages · interactions" 6): where it went and how far it got. */
export function DeliveryLine({ when, d, onRetry, onDismiss }: { when: string; d: Delivery; onRetry: () => void; onDismiss: () => void }) {
  const t = useT();
  const where = t(d.channel === "teams" ? "team.viaTeamsShort" : "team.viaMail");
  if (d.state === "failed") {
    return (
      <span className={s.delivery} data-testid="message-delivery">
        <span className={s.failed}>{t("team.deliveryFailed", { via: where })}</span>
        {d.retry && <button type="button" className={s.link} onClick={onRetry}>{t("team.deliveryRetry")}</button>}
        <button type="button" className={s.link} onClick={onDismiss}>{t("team.deliveryKeep")}</button>
      </span>
    );
  }
  const said = d.state === "sending" ? t("team.deliverySending", { via: where }) : t("team.deliverySent", { via: where }) + (d.read ? " · " + t("team.deliveryRead") : "");
  return <span className={s.delivery} data-testid="message-delivery">{d.state === "sending" ? said : when + " · " + said}</span>;
}

/** `teams`: Teams is connected for the company. `name`: who the message is for, for the lines under each platform. */
export function ChannelPicker({ value, onChange, name, teams }: { value: SendVia; onChange: (v: SendVia) => void; name: string; teams: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const cur = OPTIONS.find((o) => o.id === value) ?? OPTIONS[0];
  return (
    <div className={s.wrap} ref={box}>
      <button type="button" className={s.button} data-picked={value !== "app" ? "true" : undefined} aria-haspopup="menu" aria-expanded={open}
        aria-label={t("team.viaPick", { via: t(cur.short) })} title={t("team.viaPick", { via: t(cur.short) })} onClick={() => setOpen((o) => !o)}>
        {value === "app" ? <Bubble /> : cur.icon()}
        {value !== "app" && <span className={s.short}>{t(cur.short)}</span>}
        <Caret />
      </button>
      {open && (
        <div className={s.menu} role="menu" aria-label={t("team.viaMenu")}>
          {OPTIONS.map((o) => {
            const off = o.id === "teams" && !teams;
            return (
              <button key={o.id} type="button" role="menuitemradio" aria-checked={o.id === value} className={s.item} data-on={o.id === value ? "true" : undefined} disabled={off}
                onClick={() => { onChange(o.id); setOpen(false); }}>
                <span className={s.icon}>{o.icon()}</span>
                <span className={s.text}>
                  <span className={s.name}>{t(o.name)}</span>
                  <span className={s.sub}>{off ? t("team.viaNotConnected") : t(o.sub, { name })}</span>
                </span>
                {o.id === value && <span className={s.check}><Check /></span>}
              </button>
            );
          })}
          <p className={s.note}>{t("team.viaNote")}</p>
        </div>
      )}
    </div>
  );
}
