"use client";
// The map window of the collaboration page: what is picked, the mind map above, the org tree below, the legend.
import { useWorkspace } from "@/components/workspace/contexts";
import { Pill, statusTone, wordText } from "@/components/dashboard/shared/primitives";
import { SectionCard } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import ui from "@/components/dashboard/shared/ui.module.css";
import styles from "./CollaborationView.module.css";
import { CollabMindMap } from "./CollabMindMap";
import type { CollabModel } from "./collabModel";
import { CollabOrgTree } from "./CollabOrgTree";
import type { CollabState } from "./useCollaboration";

export function CollabMapCard({ m, s }: { m: CollabModel; s: CollabState }) {
  const { D, deptName } = useWorkspace();
  const t = useT();
  const { st, sp, stMembers, stuck, spProjects, stuckHere, emptyProjects } = m;
  const { treeMode, setTreeMode } = s;
  return (
    <SectionCard name="map">
      <div className={ui.between}>
        <div>
          <div className={styles.eyebrow}>{st ? t("dashboard.collabProjectMap") : sp ? t("dashboard.collabPersonMap") : t("dashboard.collabMap")}</div>
          <div className={styles.h}>{st ? st.name : sp ? sp.name : emptyProjects ? t("dashboard.collabNothingToMap") : t("dashboard.collabNothingSelected")}</div>
          <div className={styles.sub}>
            {st ? (stMembers.length ? t("dashboard.collabPeopleOnIt") + " " : "") + (stuck ? t("dashboard.collabWaitingOn", { name: stuck.name, reason: stuck.reason }) : st.status === "Proposed" ? t("dashboard.collabProposedNobody") : t("dashboard.collabNothingOnePerson"))
              : sp ? (spProjects.length ? t("dashboard.collabRoleOn", { head: sp.role + (sp.dept ? " · " + deptName(sp.dept) : ""), count: spProjects.length }) : t("dashboard.collabRoleNotOn", { role: sp.role })) + (stuckHere.length ? " " + t("dashboard.collabWaitingOnThemN", { count: stuckHere.length }) : "")
              : emptyProjects ? t("dashboard.collabFirstCase") : t("dashboard.collabClickToMap")}
          </div>
        </div>
        {st && <Pill tone={statusTone(st.status)}>{wordText(t, st.status)}</Pill>}
        {sp && stuckHere.length > 0 && <Pill tone="accent">{t("dashboard.collabWaitingOnThem")}</Pill>}
      </div>

      {(st || sp) && <CollabMindMap m={m} />}

      <div className={`${ui.between} ${styles.treeHead}`}>
        <div className={styles.eyebrow}>{t("dashboard.collabWhoReports")}</div>
        {D.people.length > 0 && (
          <div className={styles.seg} role="group" aria-label={t("dashboard.collabHowDraw")}>
            <button type="button" className={styles.segBtn} data-on={treeMode === "chain" ? "true" : undefined} onClick={() => setTreeMode("chain")}>{t("dashboard.collabViaOrg")}</button>
            <button type="button" className={styles.segBtn} data-on={treeMode === "lines" ? "true" : undefined} onClick={() => setTreeMode("lines")}>{t("dashboard.collabDirect")}</button>
          </div>
        )}
      </div>
      {D.people.length === 0 ? (
        <div className={ui.emptyLine}>{t("dashboard.collabOrgFills")}</div>
      ) : (
        <CollabOrgTree m={m} s={s} />
      )}

      <div className={styles.legend}>
        <span className={styles.legendItem}><span className={styles.swatch} /> {t("dashboard.collabLegendShipped")}</span>
        <span className={styles.legendItem}><span className={styles.swatch} data-tone="running" /> {t("dashboard.collabLegendRunning")}</span>
        <span className={styles.legendItem}><span className={styles.swatch} data-tone="accent" /> {t("dashboard.collabLegendWaiting")}</span>
        <span className={styles.legendItem}><span className={styles.swatchDashed} /> {t("dashboard.collabLegendProposed")}</span>
        <span className={styles.legendItem}><span className={styles.ring} /> {t("dashboard.collabLegendStuck")}</span>
      </div>
    </SectionCard>
  );
}
