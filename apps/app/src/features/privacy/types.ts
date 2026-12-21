// What the database layer hands to the export (export.ts). Types only, no imports.
export type Row = Record<string, unknown>;

/** What the database layer hands over. `identities` maps a user id to the label that person has now. */
export type ExportRows = {
  company: Row;
  exportedAt: Date;
  identities: Record<string, string>;
  tables: Record<string, Row[]>;
};
