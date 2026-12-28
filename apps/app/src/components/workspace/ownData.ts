// Which pages show data of their own, read on the server, beside what the workspace holds. After a write only those are loaded again: every other
// page is drawn from the workspace's log and seed, and gets what is new for it with the answer (server/shell-news.ts).

const bare = (appPath: string): string => appPath.replace(/(.)\/$/, "$1");

/** Pages drawn from the workspace alone. tests/unit/components/workspace/own-data.test.ts looks into each of them. */
const DRAWN_HERE: readonly RegExp[] = [
  /^\/$/, /^\/cases\/[^/]+$/, /^\/collaboration$/, /^\/feed$/, /^\/ideas?$/, /^\/inbox$/, /^\/leader$/, /^\/manager$/, /^\/problems$/, /^\/progress$/,
  /^\/projects$/, /^\/projects\/[^/]+$/, /^\/raise$/, /^\/team$/,
];

/** Drawn from the workspace, but for Jira's state, which its sync changes without an event. */
const SHOWS_JIRA = /^\/projects\/[^/]+$/;

/** Does the page at this path (without the company's prefix) show something this list does not know to be the workspace's? */
export const hasOwnData = (appPath: string): boolean => !DRAWN_HERE.some((page) => page.test(bare(appPath)));
/** Can it change without the workspace's mark and stamp changing? Then an open tab loads it every minute (pollForChanges.ts). */
export const changesUnseen = (appPath: string): boolean => hasOwnData(appPath) || SHOWS_JIRA.test(bare(appPath));
