// The three rows of a person's notice settings (Paper "Notifications · interactions" 5; Kevin, 4 Dec 2026): what asks something of you, what
// moves your ideas on, and comments in Explore - each also by Teams and by mail; the bell always has everything. Which row a notice template
// belongs to, and the person's choice per row and channel. Pure.

export const NOTICE_ROWS = ["asks", "moves", "explore"] as const;
export type NoticeRow = (typeof NOTICE_ROWS)[number];

/** A comment on your idea in Explore (features/loop/notice/case.ts). */
export const EXPLORE_TEMPLATE = "loop.case.explore";

/** The notices that ask something of you: every reminder, a new idea on your desk, a question, a pass to your desk, an idea sent again, a step
 *  asked of you, a view asked, a message. The bell lists them under "Needs you" (features/inbox/notices.ts). */
export const ASKS_TEMPLATES: ReadonlySet<string> = new Set([
  "raised", "loop.case.asked", "loop.case.handed", "loop.case.reopened", "loop.case.step.added", "loop.case.step.reminded",
  "loop.case.invited", "loop.case.discussion", "loop.case.commented",
]);

export function rowOf(template: string): NoticeRow {
  if (template === EXPLORE_TEMPLATE) return "explore";
  return template.startsWith("reminder.") || ASKS_TEMPLATES.has(template) ? "asks" : "moves";
}

/** The stored choice: a NotifyPreference row `via:<channel>:<row>`. */
export const viaKey = (channel: "teams" | "mail", row: NoticeRow): string => `via:${channel}:${row}`;
export const VIA_KEYS: readonly string[] = NOTICE_ROWS.flatMap((r) => [viaKey("teams", r), viaKey("mail", r)]);

/**
 * The outside channels a person chose for a template's row, or null when they chose nothing for it (then the company's rule and their
 * old "+mail" decide, as before). Teams counts only where Teams reaches them; without a choice for a channel it keeps today's default:
 * Teams where it reaches them, else mail.
 */
export function chosenChannels(template: string, prefs: readonly { template: string; on: boolean }[], viaTeams: boolean): ("teams" | "mail")[] | null {
  const row = rowOf(template);
  const of = (key: string) => prefs.find((p) => p.template === key)?.on;
  const teams = of(viaKey("teams", row)), mail = of(viaKey("mail", row));
  if (teams === undefined && mail === undefined) return null;
  const out: ("teams" | "mail")[] = [];
  if (viaTeams && (teams ?? true)) out.push("teams");
  if (mail ?? !viaTeams) out.push("mail");
  return out;
}
