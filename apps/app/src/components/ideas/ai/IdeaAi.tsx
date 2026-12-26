"use client";
// The NextUp AI side chat on an idea's page (Paper "NextUp AI open", 35DI-1; Kevin, 4 Dec 2026): the project chat's tab and
// column (components/projects/ai), but this one answers. It asks the assistant (/api/<company>/assist) about the idea open on
// the page; the server reads the idea for the viewer and redacts it, the gate decides who answers (docs/ASSISTANT.md). It only
// reads: nothing in it changes the idea. Flag ideaAi.
import { useSearchParams } from "next/navigation";
import { useLook } from "@/components/workspace/contexts";
import { visibleTo } from "@/components/workspace/derive";
import { AreaEndSlot } from "@/components/shell/AreaFrame";
import { ProjectAi } from "@/components/projects/ai/ProjectAi";
import { useProjectAiOpen } from "@/components/projects/ai/projectAiPreview";
import { ideaBrief } from "@/features/assist/idea";
import { IdeaAiPanel } from "./IdeaAiPanel";
import s from "./IdeaAi.module.css";

/** The tab, or the open chat, for the idea in the address (/idea?id=). Nothing without the flag or an idea the viewer may open. */
export function IdeaAiSide() {
  const look = useLook();
  const id = useSearchParams().get("id");
  const [open, setOpen] = useProjectAiOpen("nh.ideaAi");
  const c = id && look.ready && look.flag("projects") && look.flag("ideaAi") ? look.S.cases.find((x) => x.id === id && visibleTo(look, x)) : undefined;
  if (!c) return null;
  // The local demo has no log on the server: the browser sends the idea's text. With a server, the server reads it itself.
  const idea = look.serverMode ? undefined : ideaBrief(c);
  return (
    <AreaEndSlot>
      {/* A laptop or monitor only: a phone's open idea is its own full screen with its own AI tab (Paper's phone frames). */}
      <div className={s.desk}>
        <ProjectAi open={open} setOpen={setOpen} panel={<IdeaAiPanel key={c.id} slug={look.tenant.slug} caseId={c.id} idea={idea} />} />
      </div>
    </AreaEndSlot>
  );
}
