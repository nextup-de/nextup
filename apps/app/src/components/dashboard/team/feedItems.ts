// One case as the Feed needs it (FeedView): facts from the log, nothing invented - who backs it, which units it
// touches, where it was raised, its latest event, its counts.
import { madeUpProfiles } from "@/components/workspace/samples";
import type { Look } from "@/components/workspace/types";
import { latestActivity, isMe as isBacker, type Activity, type Backer } from "@/features/cases/feed";
import type { ReducedCase } from "@/features/cases/reducer";
import { dashboardRow, raisedWith } from "@/features/cases/rows";
import { affectedOn, commentsOn } from "@/features/cases/selectors";
import type { T } from "@/i18n";
import { isHandle } from "@/lib/utils/format";

export const ALL_SITES = "*"; // the "every site" filter value; shown as feedAllSites
export const ALL_UNITS = "*"; // the "every unit" filter value; shown as feed.allUnits
export const ago = (t: T, days: number) => (days <= 0 ? t("common.today") : days === 1 ? t("common.yesterday") : t("team.feedDaysAgo", { count: days }));
// One case as the Feed needs it: facts from the log, nothing invented.
export type FeedItem = {
  c: ReducedCase; mine: boolean; backing: Backer[]; supported: boolean; tags: string[];
  site: string | null; raisedDay: number; lastDay: number; activity: Activity | null; backers: number; comments: number; own: boolean;
};

/** The Feed's item for a case, and the unit a case was raised in, for this viewer. */
export function feedItems(look: Look) {
  const { seed, tenant, log, me } = look;
  const P = seed.promiseDays;
  const deptNames = seed.depts.map((d) => d.name);
  const personOf = (name: string) => seed.people.find((p) => p.name === name);
  const deptNameOf = (name: string) => { const id = personOf(name)?.dept; return seed.depts.find((d) => d.id === id)?.name ?? ""; };
  const unitIdOf = (c: ReducedCase) => seed.depts.find((d) => d.name === c.fromDept)?.id ?? null;
  const siteOf = (name: string) => (isHandle(name) ? null : madeUpProfiles(look)?.(name).location ?? null);

  const myDept = deptNameOf(look.persona.who.name); // the reader's own unit: its ideas weigh a little more (feedRelevance)
  const itemOf = (c: ReducedCase): FeedItem => {
    const row = dashboardRow(c, P, me, log);
    const activity = latestActivity(c.id, log, seed.seats, tenant.actorLabels);
    // Who backs it: named when raised (no id), plus everyone who pressed "this affects me too" (their user id).
    const named = raisedWith(c).affected;
    const backing: Backer[] = [...named.map((name) => ({ userId: null, name })), ...affectedOn(log, c.id).filter((a) => !named.includes(a.name)).map((a) => ({ userId: a.userId, name: a.name }))]
      .filter((b) => !deptNames.includes(b.name));
    const routeDept = c.route ? seed.depts.find((d) => d.id === c.route?.owner.dept)?.name ?? null : null;
    const tags = [...new Set([c.fromDept, ...(routeDept ? [routeDept] : []), ...row.affected.filter((n) => deptNames.includes(n))])];
    return {
      c, mine: row.mine, backing, supported: backing.some((b) => isBacker(b, me)), tags,
      site: siteOf(c.from), raisedDay: c.raisedDay, lastDay: activity?.day ?? c.raisedDay, activity, backers: backing.length, comments: commentsOn(log, c.id).filter((m) => !m.rescore).length, own: !!myDept && tags.includes(myDept),
    };
  };
  return { itemOf, unitIdOf };
}
