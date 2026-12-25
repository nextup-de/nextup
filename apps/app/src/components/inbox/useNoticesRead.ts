"use client";
// The notices this person marked read here, before the server's own list comes back (router.refresh), and whether marking failed.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import type { NoticeView } from "@/features/notify/notices";
import { markNoticesReadAction } from "@/server/actions/notices";

export function useNoticesRead(notices: NoticeView[]) {
  const { tenant } = useWorkspace();
  const router = useRouter();
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const markAll = () => start(async () => {
    const r = await markNoticesReadAction(tenant.slug);
    if (!r.ok) { setFailed(true); return; }
    setFailed(false);
    setReadIds(new Set(notices.map((n) => n.id))); // the server marked every one, the hidden echoes too
    router.refresh();
  });
  const markOne = (id: string) => start(async () => {
    const r = await markNoticesReadAction(tenant.slug, [id]);
    if (r.ok) { setReadIds((s) => new Set(s).add(id)); router.refresh(); } else setFailed(true);
  });
  return { readIds, failed, pending, markAll, markOne };
}
