"use client";
// The project window of the collaboration page: search, sort and filter, the picked project, then the list in pages.
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { Empty, Pill, statusTone, wordText } from "@/components/dashboard/shared/primitives";
import { DataTable, DeptChip, PersonFace, SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import ui from "@/components/dashboard/shared/ui.module.css";
import styles from "./CollaborationView.module.css";
import { STATUS_ORDER, type ProjectSort } from "./collaboration";
import type { CollabModel } from "./collabModel";
import type { CollabState } from "./useCollaboration";

export function CollabProjectsCard({ m, s }: { m: CollabModel; s: CollabState }) {
  const { deptName, href } = useWorkspace();
  const t = useT();
  const { st, sp, stuck, initiatives, emptyProjects, projectMode, pSorted, pRows, pCur, pPages, pSize, paging, pickProject, pickPerson } = m;
  const { pq, setPq, pSort, setPSort, pFilter, setPFilter, setPPage, setSel } = s;
  return (
    <SectionCard name="projects">
      <div className={ui.between}>
        <div className={styles.h}>{t("dashboard.collabProjects")}</div>
        {initiatives.length > 0 && <span className={ui.small}>{t("dashboard.collabCountOf", { n: pSorted.length, total: initiatives.length })}</span>}
      </div>
      {!emptyProjects && (
        <div className={styles.tools}>
          <input className={styles.search} type="search" placeholder={t("dashboard.collabSearchProjects")} value={pq} onChange={(e) => { setPq(e.target.value); setPPage(0); }} aria-label={t("dashboard.collabSearchProjects")} />
          <select className={styles.select} value={pSort} onChange={(e) => { setPSort(e.target.value as ProjectSort); setPPage(0); }} aria-label={t("dashboard.collabSortProjects")}>
            <option value="wait">{t("dashboard.collabSortWait")}</option>
            <option value="status">{t("dashboard.collabSortStatus")}</option>
            <option value="people">{t("dashboard.collabSortPeople")}</option>
            <option value="title">{t("dashboard.sortAZ")}</option>
          </select>
          <select className={styles.select} data-on={pFilter !== "All" ? "true" : undefined} value={pFilter} onChange={(e) => { setPFilter(e.target.value); setPPage(0); }} aria-label={t("dashboard.collabFilterProjects")}>
            <option value="All">{t("dashboard.collabAllStatuses")}</option>
            <option value="Stuck">{t("dashboard.collabStuckOnSomeone")}</option>
            {STATUS_ORDER.map((s) => <option key={s} value={s}>{wordText(t, s)}</option>)}
          </select>
        </div>
      )}
      {st && (
        <div key={st.id} className={styles.detail}>
          <div className={styles.eyebrow}>{t("dashboard.collabSelectedProject")}</div>
          <div className={styles.detailTitle}>{st.name}</div>
          <div className={`${ui.chips} ${styles.selMeta}`}>
            <Pill tone={statusTone(st.status)}>{wordText(t, st.status)}</Pill>
            <span className={ui.small}>{st.stage}</span>
            {st.depts.map((d) => <DeptChip key={d} name={deptName(d)} />)}
          </div>
          <div className={`${ui.body} ${styles.why}`}>{t("dashboard.collabStartedBecause", { why: st.why })}</div>
          {stuck && (
            <div className={styles.stuck} onClick={() => pickPerson(stuck.name)}>
              <PersonFace name={stuck.name} size="sm" />
              <span><b>{t("dashboard.collabStuckAt", { name: stuck.name })}</b> - {stuck.reason}</span>
            </div>
          )}
          <div className={styles.go}>
            {projectMode ? (
              <Link href={href("/projects/" + st.id)} className={styles.goBtn}>{t("dashboard.collabOpenProject")}</Link>
            ) : st.idea ? (
              <Link href={href("/ideas?id=" + st.idea)} className={styles.goBtn}>{t("dashboard.collabOpenIdeas")}</Link>
            ) : st.status === "Shipped" ? (
              <Link href={href("/projects/progress")} className={styles.goBtn}>{t("dashboard.collabSeeOutcome")}</Link>
            ) : (
              <span className={styles.goNone}>{t("dashboard.collabNoIdeaPage")}</span>
            )}
            <button type="button" className={ui.textlink} onClick={() => setSel({ kind: "none" })}>{t("common.close")}</button>
          </div>
        </div>
      )}
      <div className={styles.listBox}>
        {emptyProjects && <Empty title={t("dashboard.collabNothingYet")} sub={t("dashboard.collabFirstCase")} />}
        {!emptyProjects && pSorted.length === 0 && <div className={ui.emptyLine}>{t("dashboard.collabNoProjectMatches")}</div>}
        {pRows.length > 0 && (
          <DataTable
            testId="collab-projects"
            rows={pRows}
            rowKey={(row) => row.id}
            empty=""
            columns={[
              {
                key: "name", header: t("progress.collabColProject"), render: (row) => {
                  const mine = sp ? row.members.some((m) => m.name === sp.name) || row.stuckOn?.name === sp.name : false;
                  return (
                    <>
                      <button type="button" className={styles.pick} data-active={st?.id === row.id || mine ? "true" : undefined} onClick={() => pickProject(row.id)}>{row.name}</button>
                      <div className={styles.rowMeta}>
                        {row.depts.map((d) => <DeptChip key={d} name={deptName(d)} />)}
                        <span>{row.people ? t("dashboard.collabNPeople", { n: row.people }) : t("dashboard.collabNobodyAssigned")}{row.stuckOn ? " · " + t("dashboard.collabStuckAtLc", { name: row.stuckOn.name }) : ""}</span>
                      </div>
                    </>
                  );
                },
              },
              { key: "status", header: t("progress.collabColStatus"), width: "max-content", render: (row) => <Pill tone={statusTone(row.status)}>{wordText(t, row.status)}</Pill> },
            ]}
            paging={paging(pCur, pPages, pSorted.length ? pCur * pSize + 1 : 0, Math.min(pSorted.length, (pCur + 1) * pSize), pSorted.length, setPPage)}
          />
        )}
      </div>
    </SectionCard>
  );
}
