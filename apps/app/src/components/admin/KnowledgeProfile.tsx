// The company profile on /admin/knowledge: vision, mission, business model and principles, or that none is filled in.
// Props in, JSX out.
import type { Profile } from "@/features/knowledge";
import { SectionCard } from "@/components/ui/elements";
import { getT } from "@/i18n/server";
import c from "@/app/admin/people/console.module.css";

export async function KnowledgeProfile({ profile }: { profile: Profile | null }) {
  const t = await getT();
  const none = t("adminConsole.none");
  const hasProfile = profile && (profile.vision || profile.mission || profile.businessModel || profile.principles.length);
  return (
    <SectionCard title={t("adminPrivacy.kProfile")} name="profile">
      {hasProfile ? (
        <dl className={c.facts}>
          {([
            [t("adminPrivacy.kVision"), profile.vision],
            [t("adminPrivacy.kMission"), profile.mission],
            [t("adminPrivacy.kModel"), profile.businessModel],
            [t("adminPrivacy.kPrinciples"), profile.principles.join(" · ")],
          ] as const).map(([label, value]) => (
            <div key={label} className={c.fact}>
              <dt>{label}</dt>
              <dd>{value || none}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className={c.note}>{t("adminPrivacy.kProfileEmpty")}</p>
      )}
    </SectionCard>
  );
}
