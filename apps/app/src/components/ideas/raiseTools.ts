// What the raise page (Raise.tsx) hands to the tools that work it from outside (SampleContent.RaiseTools): its state and this
// render's clicks. Only the shape; the demo brings the tools (components/demo/RaiseTools.tsx).
import type { Desk } from "@/features/ideas/desks";
import type { RaiseCtx } from "./useRaisePage";

export type RaiseToolsProps = {
  r: RaiseCtx;
  /** Send what is in the start form or the composer. */
  send: () => void;
  /** Open the last look. */
  preview: () => void;
  /** Confirm the last look: the desks are looked for. */
  confirm: () => void;
  /** Publish to a desk. */
  publish: (to: Desk) => Promise<void>;
};
