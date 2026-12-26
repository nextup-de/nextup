"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Opens a form in the builder ("new": an empty one), or the list again (null). The rest of the address stays. */
export function useGoToForm() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (formId: string | null, how: "push" | "replace" = "push") => {
    const next = new URLSearchParams(params);
    if (formId === null) next.delete("form"); else next.set("form", formId);
    router[how](`${pathname}?${next}`, { scroll: false });
  };
}
