"use client";
// The line on a sign-in card in a demo company: nothing here can be switched on.
import { Banner } from "@/components/ui/elements";
import { useT } from "@/i18n/client";

export function SignInDemo({ demo }: { demo: boolean }) {
  const t = useT();
  return demo ? <div data-testid="signin-demo"><Banner tone="quiet">{t("settingsSignIn.demo")}</Banner></div> : null;
}
