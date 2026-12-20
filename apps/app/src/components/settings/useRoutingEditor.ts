"use client";
// State of the routing table: which route is open in the drawer, its owner, the delete question, the test box,
// and the save handler. Every change calls an action from src/server/actions/settings/org.ts.
import { useState, useTransition, type FormEvent } from "react";
import type { Knowledge, RoleRow, RuleRow } from "@/features/knowledge";
import { propose, keywordHits } from "@/features/routing";
import { routeKeyFor } from "@/features/settings/routing-view";
import type { MessageKey } from "@/i18n";
import { saveRouteAction, type OrgResult } from "@/server/actions/settings/org";
import { formTrimmed } from "@/lib/utils/form";
import { splitWords } from "./routingForm";

export type RoutingState = ReturnType<typeof useRoutingEditor>;

const orNull = (v: string) => (v === "" ? null : v);

export function useRoutingEditor({ slug, knowledge: k }: { slug: string; knowledge: Knowledge }) {
  const [error, setError] = useState<MessageKey | null>(null);
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<RuleRow | "new" | null>(null);
  const [owner, setOwner] = useState<string>("");
  const [deleting, setDeleting] = useState<RuleRow | null>(null);
  const [probe, setProbe] = useState("");

  const unitName = new Map(k.units.map((u) => [u.id, u.name]));
  const role = (id: string | null) => (id ? k.roles.find((x) => x.id === id) ?? null : null);
  const roleLabel = (x: RoleRow) => `${x.title} · ${unitName.get(x.orgUnitId) ?? "?"}`;
  const rules = [...k.rules].sort((a, b) => a.sort - b.sort);

  const run = (call: () => Promise<OrgResult>, after?: () => void) =>
    start(async () => {
      const res = await call();
      setError(res.ok ? null : res.error);
      if (res.ok) after?.();
    });

  const openDrawer = (rule: RuleRow | "new") => {
    setError(null);
    setOwner(rule === "new" ? "" : rule.ownerRoleId);
    setOpen(rule);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const rule = open === "new" ? null : open;
    const f = new FormData(e.currentTarget);
    const type = formTrimmed(f, "type");
    const key = rule ? rule.key : routeKeyFor(type, k.rules.map((x) => x.key));
    run(() => saveRouteAction(slug, {
      key, type, keywords: splitWords(formTrimmed(f, "keywords")), ownerRoleId: orNull(formTrimmed(f, "owner")),
      deputyRoleId: orNull(formTrimmed(f, "deputy")), buddyRoleId: orNull(formTrimmed(f, "buddy")), wait: formTrimmed(f, "wait"),
    }), () => setOpen(null));
  };

  // The keyword proposal for the test box: the same matcher the intake box uses.
  const proposal = propose(probe, rules.map((x) => ({ ...x, keys: x.keywords })));
  const hit = proposal?.route ?? null;
  const hits = hit ? keywordHits(probe, hit.keys).length : 0;

  return { unitName, role, roleLabel, error, pending, open, setOpen, owner, setOwner, deleting, setDeleting, probe, setProbe, rules, run, openDrawer, submit, proposal, hit, hits };
}
