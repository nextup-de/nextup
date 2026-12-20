// The idea of the raise page (Raise.tsx) laid out as the case will carry it: the last look (PublishPreview.tsx) and
// the Idea view (IdeaCard.tsx). Pure.
import { finishTitle } from "@/features/ideas/coach";
import { splitBody } from "@/features/ideas/brief";
import { DEMO_CASE } from "@/features/ideas/demo-script";
import { splitPrompts } from "@/features/ideas/prompts";
import { splitIdea } from "@/features/ideas/raise";
import type { Look } from "./PublishPreview";
import { isExtraLine } from "./raisePage";
import type { RaiseCtx } from "./useRaisePage";

export const bodyOf = (l: Look) => [l.description.trim(), l.context.trim(),
  l.prompts.filter((x) => x.label.trim() && x.text.trim()).map((x) => "*" + x.label.trim() + "* " + x.text.trim()).join("\n")].filter(Boolean).join("\n\n");

// "Publish": first the last look (PublishPreview.tsx) - the idea as the desk's inbox shows it, the
// author's part editable - and from there NextUp proposes the desk. The look is kept per
// draft, so closing and reopening it loses nothing.
// The last look as NextUp first lays it out: the description is the author's own first line (the
// script's case has its own); what they wrote under it is the context.
export function lookOf(r: RaiseCtx): Look {
  const { scripted, idea, ev, current, draft } = r;
  // What the case will say: the demo script's main points, or the idea as the conversation has it - its
  // first paragraph the description, "*Label* text" lines the details, the rest context (without the
  // former receiver, colleague and meeting lines of an older draft).
  const outgoing = scripted ? DEMO_CASE : { body: idea.body, upside: ev?.payload.upside ?? "" };
  const parts = splitBody(outgoing.body);
  // The first message's first paragraph only: idea.text joins later answers with a single newline, so its first
  // paragraph would swallow them and the context below would say them a second time.
  const description = scripted ? parts.description : splitIdea(current).description.trim();
  const rest = scripted ? parts.context ?? "" : [parts.description, parts.context].filter(Boolean).join("\n\n");
  const context = rest.split("\n").filter((l) => !isExtraLine(l)).join("\n").trim();
  return { title: finishTitle(draft?.title || idea.title), description, context, prompts: parts.facts };
}

// The Idea view shows the idea as the last look does (IdeaCard.tsx): its "*Label*" and "Impact:" lines
// as rows, the former receiver, colleague and meeting lines of an older draft left out but kept in the text.
export function ideaLookOf(r: RaiseCtx): { ideaLook: Look; extraLines: string[] } {
  const { shown, draft, idea } = r;
  const ctxLines = shown.context.split("\n");
  const extraLines = ctxLines.filter(isExtraLine);
  const ideaParts = splitPrompts(ctxLines.filter((l) => !isExtraLine(l)).join("\n"));
  const ideaLook: Look = { title: draft?.title || idea.title, description: shown.description, context: ideaParts.free, prompts: ideaParts.rows };
  return { ideaLook, extraLines };
}
