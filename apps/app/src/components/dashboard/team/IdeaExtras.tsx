"use client";
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { Fold } from "@/components/ui/elements";
import type { OverviewIdeaProps } from "./OverviewIdea";

// The raiser's versions and what was added since: after the attachments, in either layout (OverviewIdea).
export function IdeaExtras({ p }: { p: Pick<OverviewIdeaProps, "versions" | "added"> }) {
  const t = useT();
  return (
    <>
      {/* Folded to one line each (DESIGN_RULES §9, Kevin 7 Dec 2026): History beside it carries the versions with Compare. */}
      {p.versions.length > 0 && (
        <div className={s.sec}>
          <Fold summary={t("overview.versionsHeading")} meta={String(p.versions.length)} name="idea-versions">
          <ul className={s.list}>
            {p.versions.map((v) => (
              <li key={v.n} className={s.li}>
                <span className={s.liMain}><span className={s.liTitle}>{v.title}</span><span className={s.liSub}>{t("overview.versionRow", { n: v.n, when: v.when })}</span></span>
              </li>
            ))}
          </ul>
          </Fold>
        </div>
      )}
      {p.added.length > 0 && (
        <div className={s.sec}>
          <Fold summary={t("team.ideaAddedSince")} meta={String(p.added.length)} name="idea-added">
          {p.added.map((a, k) => (
            <div key={k} className={s.activityRow}><span className={s.plainText}>{a.text}</span><span className={s.when}>{a.when}</span></div>
          ))}
          </Fold>
        </div>
      )}
    </>
  );
}
