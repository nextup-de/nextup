"use client";
// State of the sign-in settings: the pending action, the message under a card, the open question, the new SCIM
// token (shown once, never kept), the SAML metadata source, the log export target and its last test.
import { useState, useTransition, type FormEvent } from "react";
import { useT } from "@/i18n/client";
import { replaceScimTokenAction, type SignInResult } from "@/server/actions/settings/sign-in";
import type { SignInView } from "./SignInSettings";

export type SignInCard = "oidc" | "saml" | "scim" | "logsink";
type Ask = "oidc" | "saml" | "token" | null;
export type SignInSettingsState = ReturnType<typeof useSignInSettings>;

export function useSignInSettings(view: SignInView) {
  const t = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ card: SignInCard; error: boolean; text: string } | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [token, setToken] = useState<string | null>(null);
  const [samlSource, setSamlSource] = useState<"url" | "file" | "keep">(view.saml.saved ? "keep" : "url");
  const [samlXml, setSamlXml] = useState("");
  const [target, setTarget] = useState(view.logsink.target);
  const [exportTest, setExportTest] = useState<{ ok: boolean; detail: string; at: string } | null>(null);

  const run = (card: SignInCard, call: () => Promise<SignInResult>, after?: (r: Extract<SignInResult, { ok: true }>) => void, okText: boolean = true) =>
    start(async () => {
      const r = await call();
      if (r.ok) {
        setMsg(okText ? { card, error: false, text: t("settingsSignIn.saved") } : null);
        after?.(r);
      } else {
        setMsg({ card, error: true, text: t(r.error, { errors: (r.errors ?? []).join("; ") }) });
      }
    });

  const fields = (e: FormEvent<HTMLFormElement>): Record<string, string> => {
    e.preventDefault();
    const out: Record<string, string> = {};
    for (const [k, v] of new FormData(e.currentTarget)) if (typeof v === "string") out[k] = v;
    return out;
  };
  const newToken = () => run("scim", () => replaceScimTokenAction(view.slug), (r) => setToken(r.token ?? null), false);

  return {
    pending, msg, ask, setAsk, token, setToken, samlSource, setSamlSource, samlXml, setSamlXml, target, setTarget,
    exportTest, setExportTest, run, fields, newToken,
  };
}
