"use client";
import { useState } from "react";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import { milestoneCards, type MilestoneCard } from "@/features/projects/milestones-view";
import { useRights, useSend } from "../../parts";
import { StepPanel } from "../../steps/StepPanel";
import type { ToolProps } from "../../tools/types";
import { CreateDialog } from "./CreateDialog";
import { MilestoneArticle, type OpenStep } from "./MilestoneArticle";
import { useMilestoneText } from "./useMilestoneText";
import styles from "./Milestones.module.css";

export function Milestones({ p, jira }: ToolProps) {
  const { S } = useWorkspace();
  const act = useAct();
  const tx = useMilestoneText();
  const rights = useRights(p);
  const send = useSend(p);
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState<"open" | "shipped" | null>(null);
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [panel, setPanel] = useState<OpenStep | null>(null);
  const cards = milestoneCards(p, S.day);
  const needle = query.trim().toLowerCase();
  const matches = (card: MilestoneCard) => !needle || card.milestone.title.toLowerCase().includes(needle);
  const shown = cards.filter((card) => matches(card) && (only === null || (only === "shipped") === (card.state === "shipped")));
  const openCount = cards.filter((card) => card.state !== "shipped").length;
  const editor = rights.addStep;
  // A Jira chip only while the company's Jira and the project's sync are both on.
  const syncing = jira.state === "synced" && p.sync?.system === "jira" && p.sync.on;

  const add = (input: Parameters<typeof act.project.milestone.add>[1]) =>
    send("project.milestone.added", { milestoneId: "probe", ...input }, () => act.project.milestone.add(p.id, input));
  const showOnly = (which: "open" | "shipped") => setOnly(only === which ? null : which);

  return <section className={styles.milestones} aria-label={tx("label")}>
    <div className={styles.toolbar}>
      <input className={styles.search} type="search" aria-label={tx("search")} placeholder={tx("search")} value={query}
        onChange={(e) => setQuery(e.target.value)} />
      <button type="button" className={styles.control} aria-pressed={only === "open"} onClick={() => showOnly("open")}>
        {tx("notShipped")}<span className={styles.count}>{openCount}</span>
      </button>
      <button type="button" className={styles.control} aria-pressed={only === "shipped"} onClick={() => showOnly("shipped")}>{tx("shipped")}</button>
      <span className={styles.spacer} />
      {editor && <button type="button" className={styles.create} onClick={() => setCreating(true)}>{tx("create")}</button>}
    </div>
    {cards.length === 0 && <p className={styles.empty}>{tx("empty")}</p>}
    {cards.length > 0 && shown.length === 0 && <p className={styles.empty}>{tx("emptyFilter")}</p>}
    {shown.map((card) => {
      const { id } = card.milestone;
      return <MilestoneArticle key={id} p={p} card={card} editor={editor} syncing={syncing} onPanel={setPanel}
        menuOpen={menu === id} onMenu={(open) => setMenu(open ? id : null)}
        picking={picker === id} onPicking={(open) => setPicker(open ? id : null)} />;
    })}
    {creating && <CreateDialog onClose={() => setCreating(false)} onCreate={add} />}
    {panel && <StepPanel p={p} stepId={panel.stepId} jira={jira} draftComment={panel.draft} onClose={() => setPanel(null)} />}
  </section>;
}
