// Demo profile details for the seed's people (features/demo/seed.ts PEOPLE): where they sit, and a
// work address. The seed names Ulm and "the second site"; the demo calls that one Ravensburg.
// Addresses use example.com (reserved, RFC 2606), so a click on one can never reach a real inbox.
// Only for a company whose people are the demo's (demoProfiles): a real one shows what it knows, or nothing.
import type { Profile } from "@/features/ideas/brief";

const LOCATION: Record<string, string> = {
  "E. Lindqvist": "Ulm HQ", "K. Adler": "Ulm HQ", "R. Nowak": "Ulm HQ", "C. Ilg": "Ulm HQ",
  "L. Brandt": "Ulm HQ", "B. Ehlers": "Ulm HQ", "N. Kaya": "Ulm HQ", "A. Weber": "Ulm HQ", "P. Mayer": "Ulm HQ",
  "B. Hartmann": "Ulm plant", "T. Vogel": "Ulm plant", "J. Klein": "Ulm plant", "S. Dahl": "Ulm plant", "J. Schmidt": "Ulm plant",
  "M. Roth": "Ravensburg plant", "H. Sander": "Ravensburg plant", "D. Ferraro": "Ravensburg plant",
};

// "H. Sander" -> "h.sander@example.com"
const emailOf = (name: string) =>
  name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z. ]/g, "").replace(/\.?\s+/g, ".") + "@example.com";

export const profileOf = (name: string): Profile => ({ location: LOCATION[name] ?? "Ulm HQ", email: emailOf(name) });

/** The made-up details for a demo company; nothing for a company with real people. */
export const demoProfiles = (tenant: { demoTools?: boolean }): typeof profileOf | undefined => (tenant.demoTools ? profileOf : undefined);
