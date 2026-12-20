"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useT } from "@/i18n/client";
import type { ContextPanelData } from "@/server/setup-context";
import c from "./ContextPanel.module.css";

const POLL_MS = 5000;

export function ContextWaiting({ data }: { data: ContextPanelData }) {
  const t = useT();
  const router = useRouter();
  // The run happens elsewhere; read again until it is over.
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <div className={c.wait} role="status" data-testid="setup-context-running">
      <span className={c.pulse} aria-hidden="true" />
      <p className={c.waitText}>
        {t("settingsSetupContext.running")}{" "}
        {data.startedBy ? t("settingsSetupContext.runningBy", { name: data.startedBy }) : t("settingsSetupContext.runningSomeone")}
      </p>
    </div>
  );
}
