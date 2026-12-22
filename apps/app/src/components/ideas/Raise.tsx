"use client";
// The raise page (Claude Design handoff "Raise", docs/IDEAS.md): type one line, add context and
// people, NextUp evaluates it, the coach grills you on what is missing, you review the analysis and
// publish it to the right desk.
//
//   sidebar   search, the open draft and its actions, the ideas list        RaiseSidebar
//   main      start | chat (+ progress rail) | idea | analysis             RaiseStart, RaiseChat, RaiseSheets
//   state     the hooks, in order (useRaisePage.ts)                         useRaiseState, useRaiseNav, useRaiseDerived, useRaiseSync, useRaiseDemo
//   per render what the views show and the handlers                          raiseChatView, raiseAnalysis, raiseLook, raiseSideData, raiseHandlers, raisePublishing
//   sections  the main column and the dock under the chat                    RaiseMain, RaiseDock
//
// The conversation, the drafts, the benchmark and publishing are the idea studio's (studio/useIdeaStudio.ts).
// Kept per page, not in the draft: who sees it, pins, "not sure" answers and idea edits are stand-ins
// (raisePreview.ts, RAISE-FOR-KEVIN.txt). The receiver is a desk chosen in the publish window (RaisePublish.tsx). What is open here - the conversation, the view, unsent text -
// is kept per company and person (lib/use-kept.ts): a visit to the dashboard and back finds it as it was.
//
// `script`: the static demo (app/demo, no company behind it) - the demo controls fill the demo script's
// idea and answers (features/ideas/demo-script.ts, lib/demo-controls.ts), the coach answers each with its
// prepared reply, the rail shows the script's eight topics, and nothing leaves the browser. The company's
// /raise never sets it.
import { Suspense, useEffect } from "react";
import { preload } from "react-dom";
import { isSampleId } from "@/features/demo/sample-data";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { otherDesks } from "@/features/ideas/desks";
import { choosesPosting } from "@/features/ideas/posting";
import { catalogUrl } from "@/i18n/load";
import { LOCALES } from "@/i18n";
import { RaiseMenu } from "./RaiseMenu";
import { DeskDialog } from "./RaisePublish";
import { DeskFinding } from "./DeskFinding";
import { PublishPreview } from "./PublishPreview";
import { PreviewLoading } from "./PreviewLoading";
import { RaiseSidebar } from "./RaiseSidebar";
import { Icon } from "./raiseIcons";
import { RaisePeople } from "./RaisePerson";
import { RaiseDock } from "./RaiseDock";
import { RaiseMain } from "./RaiseMain";
import { analysisView } from "./raiseAnalysis";
import { chatView } from "./raiseChatView";
import { ideaLookOf, lookOf } from "./raiseLook";
import { raiseHandlers } from "./raiseHandlers";
import { raisePublishing } from "./raisePublishing";
import { cardOf, chipsOf, rowsOf } from "./raiseSideData";
import type { Menu } from "./raisePage";
import { useRaisePage } from "./useRaisePage";
import s from "./Raise.module.css";
import { ideaPath } from "@/features/ideas/page-path";
import { sectionTabsFor } from "@/config/nav";

// Runs `run` after every render: how handlers made after the page's early return reach a ref.
function Sync({ run }: { run: () => void }) { useEffect(run); return null; }

// useSearchParams needs a Suspense boundary above it; the skeleton is what shows until the URL is read.
export function Raise(p: { script?: boolean }) {
  // RaisePage waits for every language's texts (useCatalogs below), not only the page's: start those fetches with the
  // HTML, as the root layout does for the page's own language, so the page is not held back by a second round trip.
  for (const l of LOCALES) preload(catalogUrl(l), { as: "fetch", crossOrigin: "anonymous" });
  return <Suspense fallback={<PageSkeleton kind="raise" delay />}><RaisePage {...p} /></Suspense>;
}

function RaisePage({ script = false }: { script?: boolean }) {
  const r = useRaisePage(script);
  if (!r.ready) return <PageSkeleton kind="raise" />;
  const { t, locale, seed, role, href, router, serverMode, studio, preview, draft, who, view, looking, looks, stage, menu, setMenu, sb, setSb,
    query, setQuery, myFiles, affected, extras, key, published, sending, canFinalize, keepEdit, pubStep, pubWork, sent, setPubStep, setSent,
    prepping, stillOpen, postsByName, setAsName, S, ev, scriptRef, autoPick, publishRef } = r;

  // The chat shows NextUp's reply with its short read; the full analysis opens only when asked for.
  const shownView = view === "preview" ? "chat" : view; // the last look opens over the chat
  const mine = draft ? looks[draft.id] ?? null : null;
  // Opened by a link or the back button there is no kept look yet: the first layout shows until it is edited.
  const shownLook = mine ?? (looking && draft ? lookOf(r) : null);
  const { ideaLook, extraLines } = ideaLookOf(r);
  // Where it went: the published case's own assignee; before that, the team lead it would land with.
  const lead = (draft?.caseId ? S.cases.find((c) => c.id === draft.caseId)?.assignee : undefined) ?? ev?.lead ?? t("ideas.pageYourTeamLead");
  const team = affected[0] ?? who.line.split(",")[0];
  const chat = chatView(r, lead, team);
  const { analysis, cats, finalDoc, exportIdea, exportAnalysis } = analysisView(r, { lead, team, mine, shownLook, ...chat });
  const pub = raisePublishing(r, { mine, shownLook, finalDoc, cats });
  const { go, setLook, openLook, withAnswer, publish, confirmLook } = pub;
  const a = raiseHandlers(r, { go, openLook, extraLines, ...chat });

  // This render's handlers, for the demo controls (handed over after the render, see Sync).
  const syncScript = () => {
    scriptRef.current = {
      send: stage === "start" ? a.startRaise : a.send, preview: openLook,
      findReceiver: () => { autoPick.current = true; confirmLook(); },
    };
    publishRef.current = publish;
  };
  // The Ideas area's pages at the top of this side view: this page and Mine (config/nav.ts; managers raise nothing and get none).
  const ideaPages = sectionTabsFor("ideas", { role, serverMode }).map((page) => ({ key: page.key, label: t(page.labelKey), href: href(page.href), current: page.key === "raise" }));

  const { chips, fileChips } = chipsOf(r, a);
  const menuFor = (at: NonNullable<Menu>["at"]) => menu && menu.at === at ? (
    <RaiseMenu at={at === "card" ? "card" : at === "start" ? "under" : "bar"} view={menu.view} onView={(v) => setMenu({ at, view: v })} onClose={() => setMenu(null)}
      extras={extras} onExtras={(x) => preview.setExtras(key, x)} affected={affected} onAffected={a.setAffected}
      files={myFiles} onAddFiles={a.addFiles} onRemoveFile={a.removeFile} people={seed.people} depts={seed.depts} me={who.name} />
  ) : null;
  const card = cardOf(r, { shownView, go, chips, fileChips, menu: menuFor("card") });
  const rows = rowsOf(r);

  const offerPublish = !!chat.lastAi && !sending && !published && canFinalize && !chat.asking && keepEdit !== chat.lastAi;
  const dock = pubStep || prepping ? null : (
    <RaiseDock r={r} offerPublish={offerPublish} menu={menuFor("add")} onPublish={openLook} onKeepEditing={a.keepEditing} onLeave={a.leftEmpty}
      onSend={a.send} onAddFiles={a.addFiles} />
  );
  const main = (
    <RaiseMain r={r} shownView={shownView} chat={chat} ideaLook={ideaLook} fileChips={fileChips} menu={menuFor("start")} dock={dock}
      analysis={analysis} exportIdea={exportIdea} exportAnalysis={exportAnalysis} go={go} onStart={a.startRaise} onEditLook={a.editLook}
      onAffected={a.setAffected} onAddFiles={a.addFiles} onRemoveFile={a.removeFile} />
  );

  return (
    <RaisePeople.Provider value={{ people: seed.people, depts: seed.depts }}>
    {/* Busy while a reply is on its way: the dock (the field, or Publish) settles once it is stored. */}
    <div className={s.root} data-sb={sb} data-raise-root="" aria-busy={!!sending || undefined}>
      <Sync run={syncScript} />
      <div className={s.sbShell}>
        <RaiseSidebar pages={ideaPages} query={query} onQuery={setQuery} onHide={() => { setSb("hidden"); setMenu(null); }} card={card} rows={rows} loaded={studio.loaded}
          onPick={(id) => { if (isSampleId(id)) router.push(href(ideaPath(id))); else a.openDraft(id); }} onPin={preview.togglePin} onNew={a.newIdea} />
      </div>
      <button type="button" className={s.scrim} onClick={() => setSb("hidden")} aria-label={t("ideas.pageCloseSidebar")} />
      {pubStep && !("desks" in pubStep) && (
        <DeskFinding work={pubStep} steps={[t("ideas.pageStepReading"), t("ideas.pageStepRouter"), t("ideas.pageStepOrg"), t("ideas.pageStepRanking")]} />
      )}
      {pubStep && "desks" in pubStep && (
        <DeskDialog desks={pubStep.desks} aiOff={pubStep.aiOff} search={(q) => otherDesks(seed.routes, seed.seats, q, locale).map(withAnswer)} work={pubWork} sent={sent} mineHref={href("/ideas")}
          onCancel={() => { setPubStep(null); setSent(null); }} onConfirm={(to) => void publish(to)} />
      )}
      {prepping && <PreviewLoading />}
      {looking && shownLook && draft && !published && (
        <PublishPreview look={shownLook} onLook={setLook} stillOpen={stillOpen}
          affected={affected} depts={seed.depts.map((d) => d.name)} onAffected={a.setAffected}
          files={myFiles} onAddFiles={a.addFiles} onRemoveFile={a.removeFile}
          onClose={() => go("chat")} onBack={() => { go("chat"); a.keepEditing(); }} onConfirm={confirmLook}
          onExport={() => { if (!mine && shownLook) setLook(shownLook); go("export"); }}
          posting={choosesPosting({ role, name: who.name, handle: who.handle ?? null }) && who.handle ? { handle: who.handle, name: who.name, asName: postsByName, onChange: setAsName } : undefined} />
      )}
      <div className={s.main}>
        <div className={s.showSb}><button type="button" className={s.iconBtn} onClick={() => setSb("open")} title={t("ideas.pageShowSidebar")} aria-label={t("ideas.pageShowSidebar")}><Icon name="sidebar" size={12} /></button></div>
        {main}
      </div>
    </div>
    </RaisePeople.Provider>
  );
}
