"use client";
// The cases around a case, as the viewer may read them: the title and the link of another case or project only when
// the viewer may open it; otherwise nothing, and the caller words it generically ("a case"). A hidden case's title is never leaked.
import { useLook } from "@/components/workspace/contexts";
import { canOpen } from "@/components/workspace/derive";
import { isPrivateIdea } from "@/features/cases/visibility";
import { isOpenDraft, mayReadDraft } from "@/features/projects/views";
import { ideaPath } from "@/features/ideas/page-path";

export type Related = { title: string | null; to: string | null };

export function useRelatedCase() {
  const look = useLook();
  const { S, href, role, actorUserId } = look;
  const openable = (id: string) => {
    const c = S.cases.find((x) => x.id === id);
    return c !== undefined && canOpen(look, c);
  };
  /** A case of the company: its title and page when the viewer may open it. */
  const ofCase = (id: string): Related => {
    const c = S.cases.find((x) => x.id === id);
    return c && canOpen(look, c) ? { title: c.title, to: href(ideaPath(c.id)) } : { title: null, to: null };
  };
  /** A case or a project (a duplicate may be either): a draft the viewer may not read counts as hidden. */
  const ofCaseOrProject = (id: string): Related => {
    const found = ofCase(id);
    if (found.title !== null) return found;
    const p = S.projects.find((x) => x.id === id);
    if (!p) return found;
    const hidden = isOpenDraft(p) && !mayReadDraft(p, { role, userId: actorUserId }, S.cases.some((x) => p.sources.includes(x.id) && isPrivateIdea(x)));
    return hidden ? found : { title: p.title, to: href("/projects/" + encodeURIComponent(p.id)) };
  };
  return { openable, ofCase, ofCaseOrProject };
}
