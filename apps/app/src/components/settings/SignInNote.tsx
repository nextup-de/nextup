"use client";
// The message under a sign-in card after its last action: saved, or what went wrong.
import { Foot } from "./SettingsParts";
import type { SignInCard, SignInSettingsState } from "./useSignInSettings";

export function SignInNote({ v, card }: { v: SignInSettingsState; card: SignInCard }) {
  const { msg } = v;
  return msg?.card === card ? (
    <Foot status={msg.text} tone={msg.error ? "error" : undefined} statusTestId={`signin-msg-${card}`}>{null}</Foot>
  ) : null;
}
