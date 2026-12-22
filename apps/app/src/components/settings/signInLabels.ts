// Labels and date stamps of the sign-in settings. Pure.
import type { MessageKey } from "@/i18n";

export type SignInState = "off" | "on" | "needsYou" | "error" | "demo";

export const STATE_LABEL: Record<SignInState, MessageKey> = {
  on: "settingsSignIn.stateOn", off: "settingsSignIn.stateOff", needsYou: "settingsSignIn.stateNeedsYou",
  error: "settingsSignIn.stateError", demo: "settingsSignIn.stateDemo",
};
// What a failed SSO test stores as its detail (server/identity/finish.ts SsoErrorCode).
export const SSO_CODE: Record<string, MessageKey> = {
  demo_company: "ssoLogin.demo_company", not_on: "ssoLogin.not_on", state: "ssoLogin.state", expired: "ssoLogin.expired",
  invalid_response: "ssoLogin.invalid_response", email_unverified: "ssoLogin.email_unverified", no_email: "ssoLogin.no_email",
  unknown_user: "ssoLogin.unknown_user", ambiguous: "ssoLogin.ambiguous", inactive: "ssoLogin.inactive", failed: "ssoLogin.failed",
  private_address: "ssoLogin.private_address",
};
export const stamp = (iso: string) => iso.slice(0, 16).replace("T", " ");
export const day = (iso: string) => iso.slice(0, 10);
