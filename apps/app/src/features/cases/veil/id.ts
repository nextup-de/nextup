// The ids that stand for a person under a handle in one idea (veil.ts makes and undoes them). Without imports: the lists that have to know one ask here.
const PREFIX = "anon_";

/** Is this an id made for one idea, not a person's own? Two of them may be the same person: only the handle beside them says so. */
export const isVeiled = (id: unknown): boolean => typeof id === "string" && /^anon_[0-9a-f]{32}$/.test(id);
export const veiledId = (digest: string): string => PREFIX + digest.slice(0, 32);
export const mentionsVeiled = (text: string): boolean => text.includes(PREFIX);
