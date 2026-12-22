// What exists of the company's structure, as lib/db/setup-counts.ts counts it for setupStep() (sections.ts). Types only, no imports.
export type SetupCounts = { named: boolean; units: number; seats: number; routes: number; members: number };

/** A person to pick for a seat. */
export type MemberOption = { id: string; name: string };
