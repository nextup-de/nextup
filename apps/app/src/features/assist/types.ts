// How many of each kind of personal data or secret the redaction replaced (redact.ts); lib/db/assist.ts stores the counts. No imports.
export type HitKind = "secret" | "email" | "iban" | "card" | "vin" | "phone" | "custom" | "name";
export type Hits = Partial<Record<HitKind, number>>;
