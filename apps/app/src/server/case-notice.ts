// Where a company lives, for the links in its messages. The raise notice itself is planned and sent by the
// outbox (server/notify/dispatch.ts, server/notify/channels/mail.ts).
import { companyUrl } from "@/features/tenant/urls";

/** Where this company lives, for the links in the message. */
export function companyBaseUrl(slug: string): string {
  return companyUrl(slug);
}
