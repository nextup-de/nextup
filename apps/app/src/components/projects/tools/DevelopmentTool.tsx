"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { demoDev } from "@/features/demo/dev-demo";
import { projectRepo } from "@/features/github/repo";
import type { DevAnswer } from "@/features/github/types";
import { projectDevAction } from "@/server/actions/project-dev";
import { Development } from "../dev/Development";
import { keepAfter, scopeOf, type Kept } from "../dev/scope";
import type { ToolProps } from "./types";

/** The Development tool: the server read, or the demo facts without a database (D8). Off flags read nothing (D14, D15). */
export function DevelopmentTool({ p, tool, page, jira }: ToolProps) {
  const { serverMode, flag, tenant } = useDemo();
  const on = flag("github") && flag("projectPages");
  const scope = scopeOf(tenant.slug, p.id, projectRepo(p)?.url ?? "");
  const [reads, setReads] = useState(0);
  const [kept, setKept] = useState<Kept | null>(null);
  const [answer, setAnswer] = useState<DevAnswer | null>(null);
  const linkCount = p.links.length;

  const demo = useMemo(() => (serverMode ? null : demoDev(p)), [serverMode, p]);
  useEffect(() => {
    let live = true;
    const apply = (next: DevAnswer) => { if (!live) return; setAnswer(next); setKept((prev) => keepAfter(prev, next, scope)); };
    if (!on) apply({ state: "not-configured", reason: "disabled" });
    else if (demo) apply(demo);
    else projectDevAction(p.id).then(apply, () => apply({ state: "offline" }));
    return () => { live = false; };
  }, [on, demo, p.id, scope, reads, linkCount]);

  const retry = useCallback(() => setReads((n) => n + 1), []);
  if (!answer) return <div aria-busy="true" />;
  const stale = kept && kept.scope === scope ? kept.facts : null;
  return <Development p={p} answer={answer} stale={stale} jira={jira} ids={{ projectId: p.id, pageId: page.id, toolId: tool.id }} onLink={retry} onRetry={retry} />;
}
