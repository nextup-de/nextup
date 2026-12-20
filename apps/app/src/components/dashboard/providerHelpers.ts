// Pure helpers of DemoProvider: the role a first visit guesses from its address, a day formatter that
// remembers, and a name's initials.
import type { Role } from "@/config/roles";
import type { DayFmt } from "@/features/cases/rows";

// First visit: the URL says which role the visitor meant (/dashboard, /manager or /settings -> manager, /inbox or /leader -> leader: the one inbox is the leader's home, plan INB D3).
// Everything else - the front door /[company] included - starts as the employee: the login sends
// people in there, and the employee's Raise page is where every case begins.
export function roleFromPath(path: string): Role {
  if (path === "/dashboard" || path.startsWith("/dashboard/") || path === "/manager" || path.startsWith("/manager/") || path === "/settings" || path.startsWith("/settings/")) return "manager";
  if (path === "/leader" || path.startsWith("/leader/") || path === "/inbox" || path.startsWith("/inbox/")) return "leader";
  return "member";
}

// A page with thousands of dates asks for a few hundred distinct days, and each answer walks the calendar and builds
// an Intl formatter: remember what a formatter has said.
export function rememberDays(fmt: DayFmt): DayFmt {
  const seen = new Map<number, string>();
  return (d) => {
    let out = seen.get(d);
    if (out === undefined) { out = fmt(d); seen.set(d, out); }
    return out;
  };
}

export const iniOf = (name: string) => name.split(" ").map((w) => w[0]).join("").slice(0, 2);
