// The demo's people have made-up sites and addresses. A company with real people never shows them.
import { describe, expect, it } from "vitest";
import { feedItems } from "@/components/dashboard/team/feedItems";
import { SAMPLES } from "@/components/demo/samples";
import { madeUpProfiles } from "@/components/workspace/samples";
import type { Look } from "@/components/workspace/types";
import { emptyLog } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import { SEED } from "@/features/demo/seed";
import { personFor } from "@/features/ideas/brief";

const real = { demoTools: false }, demo = { demoTools: true };
const raised = { ...reduce(SEED, { events: [], day: 0 }).cases[0], from: "H. Sander" };
const personIn = (tenant: { demoTools?: boolean }) =>
  personFor("H. Sander", { people: SEED.people, depts: SEED.depts, ideas: [], profileOf: madeUpProfiles({ tenant, samples: SAMPLES }) });

describe("made-up profile details", () => {
  it("a real company, or one that does not say, gets no site and no address", () => {
    for (const tenant of [real, {}]) expect(personIn(tenant)).toMatchObject({ name: "H. Sander", location: "", email: "" });
  });

  it("the demo keeps them", () => {
    expect(personIn(demo)).toMatchObject({ location: "Ravensburg plant", email: "h.sander@example.com" });
  });

  it("a post in the Feed names a site in the demo only", () => {
    const siteIn = (tenant: { demoTools?: boolean }) => {
      const look = {
        seed: SEED, tenant, samples: SAMPLES, log: emptyLog(), me: { userId: null, seatIds: [], roleIds: [] }, persona: { who: { name: "K. Adler" } },
      } as unknown as Look;
      return feedItems(look).itemOf(raised).site;
    };
    expect(siteIn(demo)).toBe("Ravensburg plant");
    expect(siteIn(real)).toBeNull();
  });
});
