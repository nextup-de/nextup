// The project handlers by event type. applyProjectEvent (reduce.ts) calls the one for the event's type, or none (project.commented,
// and a clock.due fact, which finishProjects reads off the history), then adds the event to the project's history.
import { DRAFT_HANDLERS } from "./draft";
import { MILESTONE_HANDLERS } from "./milestones";
import { REQUEST_HANDLERS } from "./requests";
import { RUNNING_HANDLERS } from "./running";
import type { ProjectHandler } from "./shared";
import { STEP_HANDLERS } from "./steps";
import { TEAM_HANDLERS } from "./team";

export const PROJECT_HANDLERS = new Map<string, ProjectHandler>([
  ...TEAM_HANDLERS, ...DRAFT_HANDLERS, ...STEP_HANDLERS, ...MILESTONE_HANDLERS, ...REQUEST_HANDLERS, ...RUNNING_HANDLERS,
]);
