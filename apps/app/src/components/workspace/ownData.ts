// Which pages show data of their own, read on the server, beside what the workspace holds. After a write only those are loaded again: every other
// page is drawn from the workspace's log and seed, and gets what is new for it with the answer (server/shell-news.ts).

/** Pages drawn from the workspace alone. tests/unit/components/workspace/own-data.test.ts looks into each of them. */
export const DRAWN_HERE: readonly RegExp[] = [
  /^\/$/, /^\/cases\/[^/]+$/, /^\/collaboration$/, /^\/feed$/, /^\/ideas?$/, /^\/inbox$/, /^\/leader$/, /^\/manager$/, /^\/problems$/, /^\/progress$/,
  /^\/projects$/, /^\/projects\/[^/]+$/, /^\/raise$/, /^\/team$/,
];

/** Does the page at this path (without the company's prefix) show something this list does not know to be the workspace's? */
export const hasOwnData = (appPath: string): boolean => !DRAWN_HERE.some((page) => page.test(appPath.replace(/(.)\/$/, "$1")));
