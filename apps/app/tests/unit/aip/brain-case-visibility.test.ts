// The brain's check-in draft is built from one case: the signed-in viewer must be allowed to open it, the same
// check the agent's case context makes (review of 18 Dec 2026, finding 1). A case id from elsewhere gets null and no request.
import { beforeEach, describe, expect, it, vi } from "vitest";

const viewer = { userId: "u-member", companyId: "c1", companySlug: "acme", name: "M", handle: null, role: "member" as const, epoch: 0, issuedAt: 0 };
const mocks = vi.hoisted(() => ({
  mayOpen: vi.fn<(companyId: string, v: { userId: string; role: string }, caseId: string) => Promise<boolean | null>>(),
  askBrainCheckin: vi.fn(async () => ({ next: "n", open: [], note: null, version: "v" })),
}));

vi.mock("@/lib/db/client", () => ({ hasDatabase: () => true, getDb: () => ({}) }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: async () => viewer }));
vi.mock("@/lib/db/viewer-log", () => ({ mayOpen: mocks.mayOpen }));
vi.mock("@/server/throttle", () => ({ throttle: async () => false, clientKey: async () => "ip" }));
vi.mock("@/features/tenant", () => ({ findTenant: async () => ({ stage: "pilot" }) }));
vi.mock("@/lib/db/ai", () => ({ loadAiSettings: async () => ({ settings: { choice: "bedrock", region: "eu-central-1", model: "m", endpoint: null, deployment: null }, key: null }) }));
vi.mock("@/lib/db/ai-usage", () => ({ loadAiBudget: async () => null }));
vi.mock("@/lib/db/assist", () => ({ loadAiRouting: async () => true, loadAssistSettings: async () => ({ enabled: true, dpaSignedAt: new Date("2026-10-01"), patterns: [], ceiling: "confidential" }) }));
vi.mock("@/features/ai/gate", () => ({ aiGate: () => ({ on: true }) }));
vi.mock("@/server/brain", () => ({ brainConfigured: () => true, askBrain: vi.fn(), askBrainCheckin: mocks.askBrainCheckin }));

import { brainCheckinAction } from "@/server/actions/brain";

describe("brain check-in: only for a case the viewer may open", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "x".repeat(40));
    mocks.mayOpen.mockReset();
    mocks.askBrainCheckin.mockClear();
  });

  it("a private case of someone else: null, and the brain is never asked", async () => {
    mocks.mayOpen.mockResolvedValue(false);
    expect(await brainCheckinAction({ slug: "acme", caseId: "private-1" })).toBeNull();
    expect(mocks.askBrainCheckin).not.toHaveBeenCalled();
    expect(mocks.mayOpen).toHaveBeenCalledWith("c1", { userId: "u-member", role: "member" }, "private-1");
  });

  it("a case the viewer may open goes through", async () => {
    mocks.mayOpen.mockResolvedValue(true);
    expect(await brainCheckinAction({ slug: "acme", caseId: "mine-1" })).not.toBeNull();
    expect(mocks.askBrainCheckin).toHaveBeenCalledTimes(1);
  });
});
