"use client";
// "Set up project" in one step (Kevin, 4 Dec 2026) opens the new draft with its Set up window (?setup=1). With a database the yes
// reaches the idea page a moment later, and the page then moves on to its project by itself (DashboardView, `grewInto`): that move
// carries ?setup=1 too, but only for the project this tab just set up. Kept for the tab (sessionStorage), cleared once the window opened.
const KEY = "nh-setup-intent";

export function markSetupIntent(projectId: string): void {
  try { sessionStorage.setItem(KEY, projectId); } catch { /* storage off: the URL alone carries it */ }
}

export function hasSetupIntent(projectId: string): boolean {
  try { return sessionStorage.getItem(KEY) === projectId; } catch { return false; }
}

export function clearSetupIntent(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
