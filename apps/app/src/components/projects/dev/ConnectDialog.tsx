"use client";
import { useEffect, useRef, useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { repoOf } from "@/features/github/repo";
import type { DevAnswer } from "@/features/github/types";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useRights, useSend } from "../parts";
import dialog from "../steps/CreateStepDialog.module.css";
import styles from "./Dev.module.css";

type Props = { p: ReducedProject; answer: DevAnswer; repository: string | null; onClose: () => void; onLinked: () => void };

/** Connect a tool (frame 2JMI-2): GitHub only (D3). Who may append project.linked can link, and replace, the repository (D5, D15). */
export function ConnectDialog({ p, answer, repository, onClose, onLinked }: Props) {
  const t = useT();
  const { act } = useDemo();
  const rights = useRights(p);
  const send = useSend(p);
  const [editing, setEditing] = useState(repository === null);
  const [address, setAddress] = useState("");
  const [invalid, setInvalid] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { (first.current ?? closeRef.current)?.focus(); }, [editing]);
  const connected = answer.state === "ok";
  const submit = () => {
    const repo = repoOf(address);
    if (!repo) { setInvalid(true); return; }
    if (send("project.linked", { url: repo.url, system: "github", key: "" }, () => act.project.link(p.id, repo.url, "github", ""))) { setAddress(""); setInvalid(false); onLinked(); onClose(); }
  };
  return <div className={dialog.overlay}>
    <button type="button" className={dialog.scrim} onClick={onClose} aria-label={t("projectSteps.close")} tabIndex={-1} />
    <section className={dialog.dialog} role="dialog" aria-modal="true" aria-labelledby="dev-connect-heading" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <header className={dialog.header}>
        <h2 id="dev-connect-heading">{t("projectDev.connectTitle")}</h2>
        <button type="button" ref={closeRef} className={dialog.close} onClick={onClose} aria-label={t("projectSteps.close")}>×</button>
      </header>
      <div className={dialog.body}>
        <ul className={styles.list} aria-label={t("projectDev.connectTitle")}>
          <li className={styles["tool-row"]}>
            <span className={styles.text}><strong>{t("projectDev.github")}</strong><span className={styles.meta}>{repository ?? t("projectDev.notConnected")}</span></span>
            <span className={connected && repository ? styles.ok : styles.meta}>{connected && repository ? t("projectDev.connected") : t("projectDev.notConnected")}</span>
          </li>
        </ul>
        {rights.link
          ? (editing
            ? <form onSubmit={(e) => { e.preventDefault(); submit(); }} className={dialog.details}>
              <label htmlFor="dev-repo-address">{t("projectDev.repositoryAddress")}</label>
              <input id="dev-repo-address" ref={first} className="nh-input" value={address} onChange={(e) => { setAddress(e.target.value); setInvalid(false); }} aria-invalid={invalid || undefined} maxLength={300} />
              {invalid && <span className={dialog.error} role="alert">{t("projectDev.repositoryInvalid")}</span>}
              <div><button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!address.trim()}>{t("projectDev.link")}</button></div>
            </form>
            : <div><button type="button" className="nh-btn nh-btn-secondary nh-btn-sm" onClick={() => setEditing(true)}>{t("projectDev.replaceRepository")}</button></div>)
          : repository === null && <p className={styles.hintText}>{t("projectDev.noRepositoryHint", { name: p.lead })}</p>}
        <p className={styles.hintText}>{t("projectDev.readOnly")}</p>
        <p className={styles.hintText}>{t("projectDev.accessModel")}</p>
      </div>
    </section>
  </div>;
}
