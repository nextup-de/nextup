"use client";
// The item that is open in the inbox, in the one shape IdeaDetail / IdeaDetailPhone take: its brief, the feed, what is
// already in motion and where each decision goes. The same facts the inbox page shows (components/inbox/
// InboxPage), read from the same context, so a decide item behaves the same wherever it opens. How an idea and a case
// become an item is in open-item/.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAct, useLook, useShell } from "@/components/workspace/contexts";
import { askedForView, deskCases, inboxIdeas } from "@/components/dashboard/derive";
import type { IdeaProps } from "@/components/dashboard/leader/IdeaParts";
import { useLocale, useT } from "@/i18n/client";
import { caseItem } from "./open-item/caseItem";
import { ideaItem } from "./open-item/ideaItem";

/** Null when nothing is open, or the id is neither an idea waiting on this person nor a case on their desk or asked of them. */
export function useOpenItem(cid: string | null, close: () => void): IdeaProps | null {
  const look = useLook();
  const act = useAct();
  const { openSheet, showToast } = useShell();
  const t = useT();
  const locale = useLocale();
  const [now] = useState(() => new Date()); // the page renders only once `ready`, so this never meets the server render
  const router = useRouter();
  if (cid === null || !look.ready) return null;
  const open = { look, act, openSheet, showToast, t, locale, now };

  const idea = inboxIdeas(look).find((i) => i.id === cid);
  if (idea) return ideaItem(open, idea, close);
  const views = look.flag("discussion") ? askedForView(look) : [];
  const found = deskCases(look).find((c) => c.id === cid) ?? views.find((c) => c.id === cid);
  if (!found) return null;
  return caseItem(open, found, { viewing: views.includes(found), onClose: close, push: (path) => router.push(path) });
}
