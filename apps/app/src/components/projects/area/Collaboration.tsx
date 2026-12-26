"use client";
// Projects › Collaboration (Kevin, 16 Nov 2026), three lists of projects: the ones you work on but do not lead; the
// requests people outside a team sent to your projects or your unit's (help, resources, a handoff), open ones first;
// and the projects run across units, with the units as a column. A list with nothing in it is one quiet line, not an
// empty card; with nothing in any of them the page says so in one sentence (docs/DESIGN_RULES.md §1).
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { SectionCard } from "@/components/ui/elements";
import { crossUnitProjects, incomingRequests, worksOn, type TeamPerson } from "@/features/projects/collab-view";
import { visibleProjectsFor } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { idViewerOf, peopleOf } from "@/components/workspace/viewer";
import { AcrossUnits } from "./AcrossUnits";
import { CollabRequests } from "./CollabRequests";
import { WorksOn } from "./WorksOn";
import ui from "@/components/dashboard/shared/ui.module.css";
import styles from "./Area.module.css";

export function Collaboration() {
  const viewer = useViewer();
  const { persona, actorUserId } = viewer;
  const { S, demo, ready, seed } = useWorkspace();
  const t = useT();
  if (!ready) return <PageSkeleton kind="list" />;
  const list = visibleProjectsFor(S, idViewerOf(viewer), demo);
  // A unit is a department. The org rows know people by their label; a seat links the label to a user id.
  const people = peopleOf(seed.seats);
  const unitOfName = (name: string) => seed.people.find((x) => x.name === name)?.dept ?? null;
  const unitOf = (who: TeamPerson) => unitOfName((who.userId !== null ? people.find((x) => x.userId === who.userId)?.name : null) ?? who.name);
  const myUnit = unitOf({ userId: actorUserId, name: persona.who.name }) ?? (persona.role.dept || null);

  const mine = worksOn(list, actorUserId);
  const asks = incomingRequests(list, { userId: actorUserId, unit: myUnit }, unitOf);
  const across = crossUnitProjects(list, unitOf);

  if (!mine.length && !asks.length && !across.length) {
    return <SectionCard><div className={ui.emptyLine}>{t("progress.collabEmpty")}</div></SectionCard>;
  }
  // The lists with something in them, in their order; an empty one is not drawn and no hint explains a card (DESIGN_RULES §1, §9).
  const sections = [
    { name: "works-on", title: t("progress.collabWorksHead"), body: mine.length > 0 ? <WorksOn list={mine} /> : null },
    { name: "requests", title: t("progress.collabRequestsHead"), body: asks.length > 0 ? <CollabRequests rows={asks} /> : null },
    { name: "across-units", title: t("progress.collabUnitsHead"), body: across.length > 0 ? <AcrossUnits rows={across} /> : null },
  ];
  return (
    <div className={styles.stack}>
      {sections.filter((x) => x.body).map((x) => <SectionCard key={x.name} title={x.title} name={x.name}>{x.body}</SectionCard>)}
    </div>
  );
}
