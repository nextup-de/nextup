// The loop notices as the mails a test reads: one per address in one language, never to whoever did it. The app plans them in
// features/notify/plan.ts (planNotices), which tests/unit/features/notify/plan-channels.test.ts checks for shared addresses.
import type { NoticeMail } from "@/features/cases/notice";
import type { State } from "@/features/cases/reducer";
import { loopNotices, type NoticePerson } from "@/features/loop/notice";
import type { EventArg } from "@/features/loop/notice/shared";
import { DEFAULT_LOCALE, type Locale } from "@/i18n";

export type Person = Omit<NoticePerson, "email"> & { email: string };
type Args = { ev: EventArg; state: State; people: Person[]; baseUrl: string };

/** `locale`: one language for all mails, or the language of each recipient by address. */
export function loopMails({ ev, state, people, baseUrl }: Args, locale: Locale | ((email: string) => Locale) = DEFAULT_LOCALE): NoticeMail[] {
  const seen = new Set<string>();
  const actorEmail = ev.actorUserId ? people.find((p) => p.id === ev.actorUserId)?.email : undefined;
  const localeOf = (p: NoticePerson): Locale => (typeof locale === "function" ? (p.email ? locale(p.email) : DEFAULT_LOCALE) : locale);
  return loopNotices({ ev, state, people, baseUrl }, localeOf).flatMap((n) => {
    if (!n.to || n.to === actorEmail || seen.has(n.to)) return [];
    seen.add(n.to);
    return [{ to: n.to, subject: n.subject, text: n.text }];
  });
}
