"use client";
// The workspace with the demo plugged in: the sample data, the dev panel's switches and what the raise page is worked with. A
// company in stage demo gets it from app/[company]/(app)/layout.tsx, the static demo from StaticDemo.tsx.
import type { DemoParts } from "@/components/workspace/demoParts";
import { WorkspaceProvider, type WorkspaceProps } from "@/components/workspace/WorkspaceProvider";
import { clearDemoSwitch } from "./demoSwitch";
import { SAMPLES } from "./samples";
import { useSampleFolders, useSampleLayer } from "./useSampleLayer";
import { useToolset } from "./useToolset";

const PARTS: DemoParts = { samples: SAMPLES, useSampleLayer, useSampleFolders, useTools: useToolset, forget: clearDemoSwitch };

export function DemoWorkspace(props: Omit<WorkspaceProps, "parts">) {
  return <WorkspaceProvider {...props} parts={PARTS} />;
}
