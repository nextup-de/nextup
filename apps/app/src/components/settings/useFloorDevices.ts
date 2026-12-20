"use client";
// State of the floor devices settings: the code shown once, the error, the add drawer with its label and
// areas, the device to remove, and the actions from server/actions/settings/floor-devices.ts.
import { useState, useTransition } from "react";
import type { MessageKey } from "@/i18n";
import {
  createDeviceAction, issueFloorCodeAction, newPairCodeAction, removeDeviceAction,
} from "@/server/actions/settings/floor-devices";
import type { DeviceView } from "./FloorDevices";

type Secret = { kind: "pair" | "floor"; label: string; code: string };
type Outcome = { ok: true } | { ok: false; error: MessageKey };
export type FloorDevicesState = ReturnType<typeof useFloorDevices>;

export function useFloorDevices(slug: string) {
  const [secret, setSecret] = useState<Secret | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<DeviceView | null>(null);
  const [label, setLabel] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, start] = useTransition();

  const run = (work: () => Promise<Outcome>) =>
    start(async () => {
      setError(null);
      const r = await work();
      if (!r.ok) setError(r.error);
    });

  const closeAdd = () => { setAdding(false); setLabel(""); setPicked([]); };

  const newPairCode = (d: DeviceView) => run(async () => {
    const r = await newPairCodeAction(slug, d.id);
    if (!r.ok) return r;
    setSecret({ kind: "pair", label: d.label, code: r.data.pairCode });
    return { ok: true };
  });
  const newFloorCode = (m: { id: string; name: string }) => run(async () => {
    const r = await issueFloorCodeAction(slug, m.id);
    if (!r.ok) return r;
    setSecret({ kind: "floor", label: m.name, code: r.data.code });
    return { ok: true };
  });
  const create = () => run(async () => {
    const r = await createDeviceAction(slug, { label, areaIds: picked });
    if (!r.ok) return r;
    setSecret({ kind: "pair", label: r.data.label, code: r.data.pairCode });
    closeAdd();
    return { ok: true };
  });
  const remove = (d: DeviceView) => { setRemoving(null); run(() => removeDeviceAction(slug, d.id)); };

  return {
    secret, setSecret, error, adding, setAdding, removing, setRemoving, label, setLabel, picked, setPicked, pending,
    closeAdd, newPairCode, newFloorCode, create, remove,
  };
}
