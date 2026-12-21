"use client";
// State of the Members table: the server-action states (role, code, remove, seats), the filters, which dialog is
// open, and the second-factor reset. MembersView and its rows read it; every button posts a server action from
// src/server/actions/members.ts.
import { useActionState, useEffect, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import {
  addMemberAction,
  deactivateMemberAction,
  deleteMemberAction,
  inviteMemberAction,
  reactivateMemberAction,
  issueMemberCodeAction,
  memberSeatAction,
  setMemberRoleAction,
  type MemberRow,
  type RemoveState,
  type RoleState,
  type SeatState,
} from "@/server/actions/members";
import { enrolledManagersAction, resetTotpAction } from "@/server/actions/settings/totp-reset";

/** What the one code/add/invite notice shows: the actions' answers flattened into one view state. */
type Coded = { name?: string; code?: string; error?: string; problems?: string[]; warnings?: string[]; mailed?: boolean; mailError?: string; held?: boolean };

export type MembersState = ReturnType<typeof useMembersView>;

export function useMembersView({ slug, members, demo }: { slug: string; members: MemberRow[]; demo?: boolean }) {
  const t = useT();
  const [roled, setRole, saving] = useActionState<RoleState | null, FormData>(setMemberRoleAction, null);
  const [adding, setAdding] = useState<"add" | "invite" | null>(null);
  const [copied, setCopied] = useState(false);
  // Adding a person and "New code" share one state, so the code on screen is always the latest.
  // A person added or invited closes the drawer; a refusal keeps it open with its problems.
  const [coded, codeAction, coding] = useActionState<Coded, FormData>(async (_prev, form) => {
    setCopied(false);
    if (form.get("intent") === "add") {
      const r = await addMemberAction(null, form);
      if (!r.ok) return { problems: r.problems };
      if (r.data.added.code) setAdding(null);
      return { ...r.data.added, warnings: r.data.warnings };
    }
    if (form.get("intent") === "invite") {
      const r = await inviteMemberAction(null, form);
      if (!r.ok) return { problems: r.problems };
      setAdding(null);
      const { added, warnings, mailed, mailError, held } = r.data;
      return { ...added, warnings, mailed, mailError, held };
    }
    const r = await issueMemberCodeAction(null, form);
    return r.ok ? r.data : { error: r.error };
  }, {});

  const [removed, removeAction, removing] = useActionState<RemoveState | null, FormData>(async (_prev, form) => {
    const intent = form.get("intent");
    if (intent === "reactivate") return reactivateMemberAction(null, form);
    return intent === "delete" ? deleteMemberAction(null, form) : deactivateMemberAction(null, form);
  }, null);
  const [seated, seatAction, seating] = useActionState<SeatState | null, FormData>(memberSeatAction, null);
  const [asking, setAsking] = useState<MemberRow | null>(null);
  const [seatsFor, setSeatsFor] = useState<MemberRow | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  // Managers who enrolled a second factor: only they can have it reset (ADM D19).
  const [enrolled, setEnrolled] = useState<string[]>([]);
  const [exporting, setExporting] = useState<MemberRow | null>(null);
  const [pseudonymising, setPseudonymising] = useState<MemberRow | null>(null);
  const [editing, setEditing] = useState<MemberRow | null>(null);
  const [privacyMsg, setPrivacyMsg] = useState<string | null>(null);
  // After an erasure the admin gets the text to send the person, which says what stays (plan REM, C1); nothing of it is stored.
  const [reply, setReply] = useState<{ name: string } | null>(null);
  const [replyCopied, setReplyCopied] = useState(false);
  const [askingTotp, setAskingTotp] = useState<MemberRow | null>(null);
  const [totpMsg, setTotpMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [resetting, startReset] = useTransition();
  useEffect(() => {
    if (demo) return;
    let live = true;
    enrolledManagersAction(slug).then((ids) => { if (live) setEnrolled(ids); }, () => {});
    return () => { live = false; };
  }, [slug, members, demo]);
  // The clipboard may be refused (no permission, an insecure page): then the text stays on screen to select by hand.
  const copyReply = (text: string) => {
    navigator.clipboard?.writeText(text).then(() => setReplyCopied(true), () => setReplyCopied(false));
  };
  const resetTotp = (m: MemberRow) => {
    setAskingTotp(null);
    startReset(async () => {
      const r = await resetTotpAction(slug, m.id);
      if (r.ok) {
        setEnrolled((ids) => ids.filter((id) => id !== m.id));
        setTotpMsg({ ok: true, text: t("settings.totpResetDone", { name: m.name }) });
      } else setTotpMsg({ ok: false, text: t(r.error) });
    });
  };

  return {
    roled, setRole, saving, adding, setAdding, copied, setCopied, coded, codeAction, coding,
    removed, removeAction, removing, seated, seatAction, seating, asking, setAsking, seatsFor, setSeatsFor,
    query, setQuery, roleFilter, setRoleFilter, status, setStatus, enrolled, exporting, setExporting,
    pseudonymising, setPseudonymising, editing, setEditing, privacyMsg, setPrivacyMsg, reply, setReply,
    replyCopied, setReplyCopied, copyReply, askingTotp, setAskingTotp, totpMsg, resetting, resetTotp,
  };
}
