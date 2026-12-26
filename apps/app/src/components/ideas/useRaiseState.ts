"use client";
// The raise page's state (Raise.tsx): the idea studio, the URL, and what is open, typed or chosen. What is
// open here - the conversation, the view, unsent text - is kept per company and person (lib/use-kept.ts).
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { ideaContext } from "@/features/ideas/drafts";
import type { CaseProposal } from "@/features/cases/events/case";
import { EMPTY_BODY, type Caret, type Seg } from "@/features/ideas/prompts";
import { useCatalogs, useLocale, useT } from "@/i18n/client";
import { LOCALES } from "@/i18n";
import { useIdeaStudio } from "@/components/ideas/studio/useIdeaStudio";
import { useKept } from "@/lib/use-kept";
import type { BodyFocus } from "./RaisePrompts";
import type { Sent, Work } from "./RaisePublish";
import type { Look } from "./PublishPreview";
import { useRaisePreview, type FileItem } from "./raisePreview";
import type { DeskPlan, Menu } from "./raisePage";
import type { RaiseScript } from "./raiseScript";
import { useRaiseNav } from "./useRaiseNav";

export function useRaiseState(script: RaiseScript | null) {
  useCatalogs(LOCALES); // isExtraLine reads the old lines in every language
  const t = useT();
  const locale = useLocale();
  const { seed, S, ready, href, tenant, serverMode, f, sampleData } = useWorkspace();
  const { persona, role, me } = useViewer();
  const act = useAct();
  const { showToast } = useShell();
  const router = useRouter();
  const story = role === "member" ? script : null; // the demo script is the employee's story; others raise their own
  // The static demo scores and answers in this browser, against the seed it shows.
  const local = useMemo(() => (script ? { bench: ideaContext(seed.routes, seed.goals, S.cases, seed.spend), script } : null), [script, seed.routes, seed.goals, seed.spend, S.cases]);
  const studio = useIdeaStudio(tenant.slug, serverMode, persona.who.name, local);
  const scope = tenant.slug + "/" + persona.who.name; // whose page this is: what is kept across visits, per person
  const preview = useRaisePreview(scope);
  const { draft, live, threshold, sending } = studio;
  const who = persona.who;
  // Who the idea goes out as: the company preselects, the member can change it on the last look.
  const [asName, setAsName] = useState<boolean | null>(null);
  const postsByName = asName ?? seed.postAs === "name";

  const [keptStage, setStage] = useKept<"start" | "chat">(scope, "stage", "start");
  const [openId, setOpenId] = useKept<string | null>(scope, "open", null); // the draft open in the chat, reopened on the next visit
  const nav = useRaiseNav(keptStage, S.cases, me.userId);
  const [sb, setSb] = useKept<"auto" | "open" | "hidden">(scope, "sb", "hidden"); // closed until asked for. auto, after a pick from an open one: stays open on screens, the drawer closes on phones (CSS)
  const [query, setQuery] = useState("");
  const [startText, setStartText] = useKept(scope, "startText", "");
  const [segs, setSegs] = useKept<Seg[]>(scope, "segs", EMPTY_BODY); // the start composer's text and blocks under the headline
  const [askHidden, setAskHidden] = useState(false); // the author closed the questions strip for this idea
  const [bodyFocus, setBodyFocus] = useState<BodyFocus | null>(null);
  const [startAff, setStartAff] = useKept<string[]>(scope, "startAff", []);
  const [files, setFiles] = useKept<Record<string, FileItem[]>>(scope, "files", {});
  const [slot, setSlot] = useKept(scope, "slot", "n0"); // where the choices of the open idea live: the start form's key, or a draft id
  const [aliases, setAliases] = useKept<Record<string, string>>(scope, "aliases", {}); // draft id -> the start slot that made it
  const [topics, setTopics] = useKept<Record<string, string[]>>(scope, "topics", {}); // slot -> the unclear topics prepared when it was raised
  const [text, setText] = useKept(scope, "text", "");
  const [ask, setAsk] = useState<string | null>(null); // a rail question the author chose to answer now
  const [menu, setMenu] = useState<Menu>(null);
  const [evalOn, setEvalOn] = useState(false); // the first message is sent: the evaluation shows until the first reply (its phases: studio.evalRun)
  const [busy, setBusy] = useState(false);
  // Publishing: the step NextUp is on while it finds where the idea should go, then the desks to
  // choose from; `pubWork` is the step while the chosen one is published, `sent` the window afterwards.
  const [pubStep, setPubStep] = useState<null | Work | DeskPlan>(null);
  const [pubWork, setPubWork] = useState<Work | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  // The last look before publishing: per draft, the author's words as the case will carry them; open or not.
  const [looks, setLooks] = useKept<Record<string, Look>>(scope, "looks", {});
  // Per reply of NextUp's: the topics it left unclear, as they stood when the author answered it - they stay under it.
  const [asked, setAsked] = useKept<Record<string, string[]>>(scope, "asked", {});
  const [prepping, setPrepping] = useState(false); // the second between "Publish" and the last look (PreviewLoading)
  // "Keep editing" pressed under this reply: the composer is back instead of Publish, until NextUp answers again.
  const [keepEdit, setKeepEdit] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const startField = useRef<HTMLTextAreaElement>(null);
  const shownRouting = useRef<{ proposal: CaseProposal; hash: string } | null>(null); // the proposal the desk window showed, and the text it was made for
  const caretRef = useRef<Caret | null>(null); // where a block from the mini bar lands
  const fillRef = useRef<(fixed?: boolean) => void>(() => {});
  const chatField = useRef<HTMLTextAreaElement>(null);

  return {
    script, t, locale, seed, S, role, act, ready, href, tenant, showToast, serverMode, f, me, sampleData, router, story, studio, scope, preview,
    draft, live, threshold, sending, who, setAsName, postsByName, setStage, openId, setOpenId, ...nav,
    sb, setSb, query, setQuery, startText, setStartText, segs, setSegs, askHidden, setAskHidden, bodyFocus, setBodyFocus,
    startAff, setStartAff, files, setFiles, slot, setSlot, aliases, setAliases, topics, setTopics, text, setText, ask, setAsk,
    menu, setMenu, evalOn, setEvalOn, busy, setBusy, pubStep, setPubStep, pubWork, setPubWork, sent, setSent, looks, setLooks,
    asked, setAsked, prepping, setPrepping, keepEdit, setKeepEdit, now, setNow, startField, shownRouting, caretRef, fillRef, chatField,
  };
}

export type RaiseState = ReturnType<typeof useRaiseState>;
