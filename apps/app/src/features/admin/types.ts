// What Postgres says about its own state (read by lib/db/health.ts, worded by ./health.ts). No imports.

type TableCounts = {
  companies: number;
  people: number;
  events: number;
  tokens: number;
  pilotRequests: number;
};

export type MigrationState = {
  applied: number;
  latest: string | null;
  appliedAt: string | null;
  /** Migrations that started and never finished - a half-applied schema. */
  failed: string[];
};

export type DatabaseFacts = {
  /** Round trip for one trivial query, in milliseconds. */
  latencyMs: number;
  /** host:port, never the password. */
  server: string;
  database: string;
  /** Postgres' own version string, trimmed to the useful part. */
  version: string;
  counts: TableCounts;
  migrations: MigrationState | null;
};
