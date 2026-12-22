"use client";
// State of the org editor: the picked unit, the open tree branches, the search, which drawer or confirm is
// open, and the save handlers. Every change calls a server action from src/server/actions/settings/org.ts and
// keeps the refusal's message.
import { useState, useTransition, type FormEvent } from "react";
import type { Knowledge, RoleRow, UnitRow } from "@/features/knowledge";
import { unitTree, unitsWithVacancy } from "@/features/settings/org-view";
import type { MessageKey } from "@/i18n";
import {
  addRoleAction, addUnitAction, removeRoleAction, removeUnitAction, updateRoleAction, updateUnitAction, type OrgResult,
} from "@/server/actions/settings/org";
import { formTrimmed } from "@/lib/utils/form";
import type { MemberOption } from "../../features/settings/types";
import { orNull, whole } from "./orgLabels";

export type OrgEditorState = ReturnType<typeof useOrgEditor>;
type Args = { slug: string; knowledge: Knowledge; members: MemberOption[]; people?: Record<string, number> };

export function useOrgEditor({ slug, knowledge: k, members, people }: Args) {
  const [error, setError] = useState<MessageKey | null>(null);
  const [pending, start] = useTransition();
  const rows = unitTree(k.units);
  const [picked, setPicked] = useState<string | null>(rows[0]?.unit.key ?? null);
  const [open, setOpen] = useState<Set<string>>(() => new Set(rows.filter((r) => r.depth < 2).map((r) => r.unit.id)));
  const [query, setQuery] = useState("");
  const [unitDrawer, setUnitDrawer] = useState<UnitRow | "new" | null>(null);
  const [roleDrawer, setRoleDrawer] = useState<RoleRow | "new" | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "unit"; unit: UnitRow } | { kind: "role"; role: RoleRow } | null>(null);

  const unit = k.units.find((u) => u.key === picked) ?? null;
  const parentOf = (u: UnitRow) => k.units.find((p) => p.id === u.parentId) ?? null;
  const vacancy = unitsWithVacancy(k);
  const peopleOf = (u: UnitRow) => people?.[u.id] ?? u.headcount;
  const roleTitle = (id: string | null) => k.roles.find((r) => r.id === id)?.title ?? null;
  const seatsOf = (roleId: string) => k.holders.filter((h) => h.roleId === roleId).sort((a, b) => a.sort - b.sort);
  const memberName = (id: string | null) => members.find((m) => m.id === id)?.name ?? null;

  const run = (call: () => Promise<OrgResult>, after?: () => void) =>
    start(async () => {
      const r = await call();
      setError(r.ok ? null : r.error);
      if (r.ok) after?.();
    });
  const openUnit = (u: UnitRow | "new") => { setError(null); setUnitDrawer(u); };
  const openRole = (r: RoleRow | "new") => { setError(null); setRoleDrawer(r); };
  const toggle = (id: string) => setOpen((cur) => {
    const next = new Set(cur);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const saveUnit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const patch = { name: formTrimmed(f, "name"), kind: formTrimmed(f, "kind"), headcount: whole(formTrimmed(f, "headcount")), parentId: orNull(formTrimmed(f, "parentId")) };
    if (unitDrawer === "new") {
      const key = formTrimmed(f, "key").toUpperCase();
      run(() => addUnitAction(slug, { key, ...patch }), () => {
        setUnitDrawer(null);
        setPicked(key);
        if (patch.parentId) setOpen((cur) => new Set(cur).add(patch.parentId as string));
      });
    } else if (unitDrawer) {
      const id = unitDrawer.id;
      run(() => updateUnitAction(slug, id, patch), () => setUnitDrawer(null));
    }
  };

  const saveRole = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const input = {
      orgUnitId: formTrimmed(f, "orgUnitId"), title: formTrimmed(f, "title"), reportsToId: orNull(formTrimmed(f, "reportsToId")),
      decides: formTrimmed(f, "decides").split("\n").filter(Boolean), spendLimitEur: formTrimmed(f, "spend") === "" ? null : whole(formTrimmed(f, "spend")),
    };
    if (roleDrawer === "new") run(() => addRoleAction(slug, input), () => setRoleDrawer(null));
    else if (roleDrawer) { const id = roleDrawer.id; run(() => updateRoleAction(slug, id, input), () => setRoleDrawer(null)); }
  };

  const removeConfirmed = () => {
    // A refusal shows in the drawer underneath, so the dialog closes either way.
    const c = confirm;
    if (!c) return;
    setConfirm(null);
    run(
      () => (c.kind === "unit" ? removeUnitAction(slug, c.unit.id) : removeRoleAction(slug, c.role.id)),
      () => { setUnitDrawer(null); setRoleDrawer(null); if (c.kind === "unit") setPicked(null); },
    );
  };

  const roleEdit = roleDrawer && roleDrawer !== "new" ? k.roles.find((r) => r.id === roleDrawer.id) ?? roleDrawer : null;
  const unitEdit = unitDrawer && unitDrawer !== "new" ? unitDrawer : null;

  return {
    error, pending, rows, picked, setPicked, open, query, setQuery, unitDrawer, setUnitDrawer, roleDrawer, setRoleDrawer,
    confirm, setConfirm, unit, parentOf, vacancy, peopleOf, roleTitle, seatsOf, memberName, run, openUnit, openRole,
    toggle, saveUnit, saveRole, removeConfirmed, roleEdit, unitEdit,
  };
}
