// Shapes of the assistant that the database layer (lib/db/assist.ts) stores and reads too.
import type { Level } from "./classify";

// How many of each kind of personal data or secret the redaction replaced (redact.ts); lib/db/assist.ts stores the counts.
export type HitKind = "secret" | "email" | "iban" | "card" | "vin" | "phone" | "custom" | "name";
export type Hits = Partial<Record<HitKind, number>>;

export type SourceKind = "profile" | "goal" | "role" | "route" | "doc";
/** `url` is set for a file read live from Microsoft 365 - the only thing stored of it besides its title. */
export type Source = { tag: string; kind: SourceKind; label: string; level: Level; url?: string };

/**
 * `url` is set for a hit from Microsoft 365 (source "m365"); company documents have none.
 * `text` is a company document's whole text, set by the search only when it is at most WHOLE_DOC_CHARS
 * long; Microsoft 365 hits never carry it (Graph gives a snippet).
 */
export type DocHit = { id: string; title: string; snippet: string; classification: string; source: string; url?: string; text?: string | null };

/**
 * A company document this short goes to the model whole instead of as an excerpt: a 60-word excerpt of an
 * ERP table is two or three rows, and the model answered from the rows it happened to see
 * (docs/test-phase/findings/AIT-live-2026-11-09.md, F1). The `api/` extracts of the test pack are 1-2.4 KB.
 */
export const WHOLE_DOC_CHARS = 4000;
