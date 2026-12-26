"use client";
// The people window of the collaboration page: the people linked to the pick or everyone, search, sort and
// filter, the picked person, then the list in pages.
import { useWorkspace } from "@/components/workspace/contexts";
import { DataTable, DeptChip, PersonFace, SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import ui from "@/components/dashboard/shared/ui.module.css";
import styles from "./CollaborationView.module.css";
import type { PersonSort } from "./collaboration";
import type { CollabModel } from "./collabModel";
import type { CollabState } from "./useCollaboration";

export function CollabPeopleCard({ m, s }: { m: CollabModel; s: CollabState }) {
  const { D, deptName } = useWorkspace();
  const t = useT();
  const { st, sp, spProjects, stuckHere, reportsCount, scope, deptsInList, hBase, hSorted, hRows, hCur, hPages, hSize, paging, pickProject, pickPerson } = m;
  const { hq, setHq, hSort, setHSort, hDept, setHDept, setHScope, setHPage } = s;
  return (
    <SectionCard name="people">
      <div className={ui.between}>
        <div className={styles.h}>{sp ? t("dashboard.collabPerson") : t("dashboard.collabPeople")}</div>
        {(st || sp) && (
          <div className={styles.seg} role="group" aria-label={t("dashboard.collabWhichPeople")}>
            <button type="button" className={styles.segBtn} data-on={scope === "linked" ? "true" : undefined} onClick={() => { setHScope("linked"); setHPage(0); }}>{st ? t("dashboard.collabOnItBtn") : t("dashboard.collabWorksWithBtn")}</button>
            <button type="button" className={styles.segBtn} data-on={scope === "all" ? "true" : undefined} onClick={() => { setHScope("all"); setHPage(0); }}>{t("dashboard.collabEveryone")}</button>
          </div>
        )}
      </div>
      {D.people.length > 0 && (
        <div className={styles.tools}>
          <input className={styles.search} type="search" placeholder={t("dashboard.collabSearchPeople")} value={hq} onChange={(e) => { setHq(e.target.value); setHPage(0); }} aria-label={t("dashboard.collabSearchPeople")} />
          <select className={styles.select} value={hSort} onChange={(e) => { setHSort(e.target.value as PersonSort); setHPage(0); }} aria-label={t("dashboard.collabSortPeopleLabel")}>
            <option value="name">{t("dashboard.sortAZ")}</option>
            <option value="dept">{t("dashboard.collabSortDept")}</option>
            <option value="role">{t("dashboard.collabSortRole")}</option>
          </select>
          <select className={styles.select} data-on={hDept !== "All" ? "true" : undefined} value={hDept} onChange={(e) => { setHDept(e.target.value); setHPage(0); }} aria-label={t("dashboard.collabFilterPeopleDept")}>
            <option value="All">{t("dashboard.collabAllDepartments")}</option>
            {deptsInList.map((d) => <option key={d} value={d}>{deptName(d)}</option>)}
          </select>
        </div>
      )}

      {sp && (
        <div key={sp.name} className={styles.detail}>
          <div className={styles.who}>
            <PersonFace name={sp.name} />
            <div>
              <div className={styles.detailTitle}>{sp.name}</div>
              <div className={styles.rowMeta}>{sp.role}{sp.dept ? <> · <DeptChip name={deptName(sp.dept)} /></> : ""}</div>
            </div>
          </div>
          <div className={`${ui.note} ${ui.mt8}`}>
            {sp.reportsTo ? <>{t("dashboard.collabReportsTo")} <button type="button" className={ui.textlink} onClick={() => pickPerson(sp.reportsTo ?? "")}>{sp.reportsTo}</button>. </> : sp.dept ? t("dashboard.collabTopOfCompany") + " " : ""}
            {reportsCount ? t("dashboard.collabReports", { count: reportsCount }) + " " : ""}
            {spProjects.length ? t("dashboard.collabOnNames", { names: spProjects.map((p) => p.name).join(", ") }) : t("dashboard.collabNotOnCross")}
          </div>
          {stuckHere.map((pr) => (
            <div key={pr.id} className={styles.stuck} onClick={() => pickProject(pr.id)}>
              <span><b>{pr.name}</b> {t("dashboard.collabIsWaitingOnThem")} {pr.stuckOn?.reason}</span>
            </div>
          ))}
        </div>
      )}

      <div className={styles.listBox}>
        {D.people.length === 0 && !st && <div className={ui.emptyLine}>{t("dashboard.collabPeopleAppear")}</div>}
        {hBase.length > 0 && hSorted.length === 0 && <div className={ui.emptyLine}>{t("dashboard.collabNobodyMatches")}</div>}
        {hBase.length === 0 && (st || sp) && <div className={ui.emptyLine}>{st ? t("dashboard.collabNobodyAssignedYet") : t("dashboard.collabWorksWithNobody")}</div>}
        {hRows.length > 0 && (
          <DataTable
            testId="collab-people"
            rows={hRows}
            rowKey={(r) => r.name + r.role}
            empty=""
            columns={[
              {
                key: "name", header: t("progress.collabColPerson"), render: (r) => {
                  const label = r.name === "—" ? t("dashboard.listNobodyAssigned") : r.name;
                  return (
                    <span className={styles.personCell}>
                      <PersonFace name={r.name} size="sm" />
                      {r.click
                        ? <button type="button" className={styles.pick} data-active={sp?.name === r.name ? "true" : undefined} onClick={() => pickPerson(r.name)}>{label}</button>
                        : <span className={styles.memberName}>{label}</span>}
                    </span>
                  );
                },
              },
              { key: "right", header: t("progress.collabColAbout"), width: "minmax(0, 0.8fr)", render: (r) => <span className={styles.memberRole}>{r.right}</span> },
            ]}
            paging={paging(hCur, hPages, hSorted.length ? hCur * hSize + 1 : 0, Math.min(hSorted.length, (hCur + 1) * hSize), hSorted.length, setHPage)}
          />
        )}
      </div>
    </SectionCard>
  );
}
