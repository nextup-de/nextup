"use client";
// Starting a conversation about the idea (OverviewChats): whom with, then the first message.
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";

type Props = { people: { userId: string; name: string }[]; startWith: string; setStartWith: (userId: string) => void; composer: React.ReactNode };

export function StartThread({ people, startWith, setStartWith, composer }: Props) {
  const t = useT();
  return (
    <div className={s.thread}>
      <div className={s.threadBody}>
        <label className={s.chatsStartLabel} htmlFor="chats-start-with">{t("team.chatsStartWith")}</label>
        <select id="chats-start-with" className={s.chatsStartPick} value={startWith} onChange={(e) => setStartWith(e.target.value)} data-testid="chats-start-with">
          <option value="">{t("team.chatsStartPick")}</option>
          {people.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
        </select>
      </div>
      {composer}
    </div>
  );
}
