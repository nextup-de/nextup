// The demo's content for the screens that show some: components/workspace/samples.ts names the shape, WorkspaceProvider passes it on.
import type { SampleContent } from "@/components/workspace/samples";
import { BRIEFS } from "@/features/demo/briefs";
import { addDemoFile, demoVersions, listDemoFolder, removeDemoItem } from "@/features/demo/files-demo";
import { demoAttachments } from "@/features/demo/jira-attachments-demo";
import { profileOf } from "@/features/demo/profiles";
import { SAMPLE_KPIS } from "@/features/demo/sample-data";
import { sampleDecisionLines } from "@/features/demo/sample-decisions";
import { RaiseTools } from "./RaiseTools";

export const SAMPLES: SampleContent = {
  kpis: SAMPLE_KPIS,
  decisionLines: sampleDecisionLines,
  files: { list: listDemoFolder, versions: demoVersions, add: addDemoFile, remove: removeDemoItem },
  jiraAttachments: (p) => demoAttachments(p),
  briefs: BRIEFS,
  profileOf,
  RaiseTools,
};
