// Is setup only looked at, not done? Not a "use server" module.
import { hasDatabase } from "@/lib/db/client";

/** True without a database or AUTH_SECRET: every step can be looked at with the sample company, nothing saves. */
export const setupIsDemo = () => !hasDatabase() || !process.env.AUTH_SECRET;
