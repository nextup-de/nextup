"use client";
// The own profile, quiet (DESIGN_RULES §9): name, role and unit once, with the email and how others see you under them;
// the work the person shares; and Language, Mails and Microsoft 365 as one line each that opens. Ideas › Mine is in the
// nav, so nothing here links to what you sent; an empty block is not drawn.
import Link from "next/link";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { madeUpProfiles } from "@/components/workspace/samples";
import { personHref } from "@/features/people/links";
import styles from "./ProfileView.module.css";
import { M365Card } from "./M365Card";
import { LanguageSwitch } from "./LanguageSwitch";
import { NotifySettings } from "./NotifySettings";
import type { M365Card as M365CardData } from "@/server/m365-profile";
import { AwayCard } from "@/components/overload/AwayCard";
import { AwayForOthers } from "@/components/overload/AwayForOthers";
import { DeptChip, PageHeader, PersonFace, SectionCard, ShowAll, useCapped } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { ideaPath } from "@/features/ideas/page-path";

type WorkKind = "ideaRaised" | "problemRaised" | "collaboration" | "idea";
const WORK_LABEL: Record<WorkKind, MessageKey> = {
  ideaRaised: "profile.typeIdeaRaised",
  problemRaised: "profile.typeProblemRaised",
  collaboration: "profile.typeCollaboration",
  idea: "profile.typeIdea",
};
const CASE_STATUS: Record<string, MessageKey> = {
  open: "profile.statusWaiting",
  discussion: "profile.statusDiscussion",
  decided: "profile.statusDecided",
  asked: "profile.statusAsked",
  building: "profile.statusBuilding",
  shipped: "profile.statusShipped",
};

export function ProfileView({ m365, mailPrefs }: { m365?: M365CardData | null; mailPrefs?: { template: string; on: boolean }[] | null }) {
  const viewer = useViewer();
  const t = useT();
  const workspace = useWorkspace();
  const { D, seed, tenant, href, serverMode } = workspace;
  const { persona } = viewer;
  const name = persona.who.name;
  const org = seed.people.find((p) => p.name === name);
  const role = org?.role ?? persona.role.label;
  const deptId = org?.dept ?? persona.role.dept;
  const dept = seed.depts.find((d) => d.id === deptId)?.name ?? deptId;
  const madeUp = madeUpProfiles(workspace)?.(name);
  const email = viewer.email ?? madeUp?.email ?? null;
  const location = madeUp?.location ?? null;
  const anonymous = viewer.actor !== name;

  // A public profile only shows attributed work. Anonymous submissions never get joined to a person.
  const ideas = D.ideas.filter((i) => i.proposedBy.split(",")[0].trim() === name || i.team.includes(name));
  const initiatives = D.initiatives.filter((i) => i.members.some((m) => m.name === name));
  const cases = D.cases.filter((c) => viewer.actorUserId !== null && c.fromUserId === viewer.actorUserId);
  const manager = org?.reportsTo && org.reportsTo !== name ? seed.people.find((p) => p.name === org.reportsTo) : null;
  // A colleague is listed only when their seat belongs to a user with a person page (personLinks).
  const linkOf = (personName: string) => { const userId = seed.seats.find((s) => s.label === personName)?.userId; return userId ? personHref(tenant, userId) : null; };
  const colleagues = seed.people.filter((p) => p.name !== name && p.name !== manager?.name && p.dept === deptId && linkOf(p.name)).slice(0, 4);
  const work = [
    ...(cases.map((c) => ({ id: c.id, title: c.title, type: (c.kind === "idea" ? "ideaRaised" : "problemRaised") as WorkKind, status: CASE_STATUS[c.status] ? t(CASE_STATUS[c.status]) : c.status[0].toUpperCase() + c.status.slice(1), href: href(ideaPath(c.id)) }))),
    ...initiatives.map((i) => ({ id: i.id, title: i.name, type: "collaboration" as WorkKind, status: i.status, href: href("/projects/collaboration?id=" + encodeURIComponent(i.id)) })),
    ...ideas.map((i) => ({ id: i.id, title: i.title, type: "idea" as WorkKind, status: i.status, href: href("/ideas?id=" + encodeURIComponent(i.id)) })),
  ];
  const shown = useCapped(work);

  return <div className={styles.page}>
    {serverMode ? <h1 className="nh-sr">{t("profile.myProfile")}</h1> : <PageHeader title={t("profile.myProfile")} />}

    <SectionCard name="identity">
      <section className={styles.identity} aria-labelledby="profile-name">
        <span className={styles.heroFace}><PersonFace name={name} /></span>
        <div className={styles.identityText}>
          <h2 id="profile-name">{name}</h2>
          <p>{role}{dept ? <> · <DeptChip name={dept} /></> : null}</p>
          <span className={styles.affiliation}>{[location, tenant.name].filter(Boolean).join(" · ")}</span>
          {email && <a className={styles.affiliation} href={"mailto:" + email}>{email}</a>}
          {anonymous && <span className={styles.affiliation} data-testid="profile-seen-as">{t("profile.seenAsLine", { handle: viewer.actor })}</span>}
        </div>
      </section>
    </SectionCard>

    <div className={styles.columns}>
      <div className={styles.mainColumn}>
        {work.length > 0 && <SectionCard title={t("profile.yourWork")} name="work">
          <div className={styles.workList}>{shown.shown.map((item) => <Link className={styles.workItem} href={item.href} key={item.type + item.id}><span className={styles.workIcon}>{item.type === "problemRaised" ? "P" : item.type === "collaboration" ? "↗" : "✳"}</span><span className={styles.workText}><strong>{item.title}</strong><small>{t(WORK_LABEL[item.type])}</small></span><span className={styles.status}>{item.status}</span><span className={styles.arrow} aria-hidden="true">→</span></Link>)}</div>
          <ShowAll list={shown} showAll={(count) => t("common.showAll", { count })} showLess={t("common.showLess")} />
        </SectionCard>}

        {/* Absence: the own span and what to take back, then the people the viewer may set away; both are hidden in the demo. */}
        <AwayCard />
        <AwayForOthers />
      </div>

      <aside className={styles.sideColumn} aria-label={t("profile.settingsLabel")}>
        <SectionCard name="settings">
          <LanguageSwitch />
          {m365 ? <M365Card card={m365} /> : null}
          {mailPrefs ? <NotifySettings slug={tenant.slug} prefs={mailPrefs} /> : null}
        </SectionCard>
        {(manager || colleagues.length > 0) && <SectionCard title={t("profile.peopleNearby")} name="nearby"><div className={styles.people}>{manager && <PersonLink name={manager.name} subtitle={t("profile.reportsTo")} href={linkOf(manager.name)} />}{colleagues.map((p) => <PersonLink key={p.name} name={p.name} subtitle={p.role} href={linkOf(p.name)} />)}</div></SectionCard>}
      </aside>
    </div>
  </div>;
}

function PersonLink({ name, subtitle, href }: { name: string; subtitle: string; href: string | null }) {
  const { href: withPrefix } = useWorkspace();
  const body = <><PersonFace name={name} /><span><strong>{name}</strong><small>{subtitle}</small></span></>;
  return href ? <Link href={withPrefix(href)} className={styles.person}>{body}<span className={styles.arrow} aria-hidden="true">→</span></Link> : <div className={styles.person}>{body}</div>;
}
