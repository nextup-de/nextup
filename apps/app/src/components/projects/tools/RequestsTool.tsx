"use client";
import { useSearchParams } from "next/navigation";
import type { ToolProps } from "./types";
import { useRights } from "../parts";
import { FormBuilder } from "../requests/builder/FormBuilder";
import { Inbox } from "../requests/inbox/Inbox";

/** The requests and the project's forms, or with ?form=<id> (?form=new) the builder of that form, for whoever may change it. */
export function RequestsTool({ p, page, tool }: ToolProps) {
  const formId = useSearchParams().get("form");
  const mayBuild = useRights(p).addStep;
  if (formId !== null && mayBuild && (formId === "new" || p.forms.some((f) => f.id === formId))) return <FormBuilder p={p} formId={formId} />;
  return <Inbox p={p} page={page} tool={tool} />;
}
