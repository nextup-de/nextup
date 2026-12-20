"use client";
// The collaboration page's own state: what is picked, how the tree is drawn and folded, the org chart's
// canvas, and the search / sort / filter / page of the project window and the people window.
import { useEffect, useState } from "react";
import { useIdInUrl } from "@/lib/use-url-id";
import type { PeopleScope, PersonSort, ProjectSort, Sel, TreeMode } from "./collaboration";
import { useCanvas } from "./useCanvas";

export type CollabState = ReturnType<typeof useCollaboration>;

export function useCollaboration(initialId?: string) {
  const [sel, setSel] = useState<Sel>(initialId ? { kind: "project", id: initialId } : { kind: "none" });
  // A picked initiative is in the address (?id=); a picked person is not, their page has its own.
  useIdInUrl(sel.kind === "project" ? sel.id : null, (id) => setSel(id ? { kind: "project", id } : { kind: "none" }));
  const [treeMode, setTreeMode] = useState<TreeMode>("chain");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const canvas = useCanvas();
  const { startAt } = canvas;
  // Set the first view when the canvas gets its size and whenever the set of drawn people changes.
  const [fit, setFit] = useState({ key: "", w: 0, h: 0, topX: 0 });
  useEffect(() => { if (fit.w) startAt(fit.w, fit.h, fit.topX); }, [startAt, fit]);
  // Project window tools.
  const [pq, setPq] = useState(""), [pSort, setPSort] = useState<ProjectSort>("wait"), [pFilter, setPFilter] = useState("All"), [pPage, setPPage] = useState(0);
  // People window tools.
  const [hq, setHq] = useState(""), [hSort, setHSort] = useState<PersonSort>("name"), [hDept, setHDept] = useState("All"), [hScope, setHScope] = useState<PeopleScope>("linked"), [hPage, setHPage] = useState(0);
  return {
    sel, setSel, treeMode, setTreeMode, collapsed, setCollapsed, canvas, fit, setFit,
    pq, setPq, pSort, setPSort, pFilter, setPFilter, pPage, setPPage,
    hq, setHq, hSort, setHSort, hDept, setHDept, hScope, setHScope, hPage, setHPage,
  };
}
