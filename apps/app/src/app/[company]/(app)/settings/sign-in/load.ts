// What the sign-in page shows, one function per card. A card without saved settings, or with settings that no longer read, shows its defaults.
import type { SignInView, TestView } from "@/components/settings/SignInSettings";
import { holdsRealPeople } from "@/features/admin/stages";
import { soonestCert } from "@/features/identity/saml-metadata";
import { parseLogExportSettings, parseOidcSettings, parseSamlSettings, parseScimSettings, type Parsed } from "@/features/identity/settings";
import { cardState, lastTestOf, type CardKind } from "@/features/identity/sign-in-form";
import { companyOrigin, companyPrefix } from "@/features/tenant/urls";
import { exportStatus } from "@/lib/db/audit-export";
import { getIntegration, type IntegrationInfo } from "@/lib/db/integrations";
import { scimActivity, scimTokenInfo, secondFactorCount, userNameOf } from "@/lib/db/sign-in-page";
import { oidcCallbackUrl } from "@/server/identity/oidc";
import { samlAcsUrl, samlEntityId } from "@/server/identity/saml";

type Company = { id: string; slug: string; name: string; stage: string; entraTenantId: string | null };
type Page = { id: string; slug: string; demo: boolean; now: Date };
type Row = IntegrationInfo | null;

export async function loadSignInView(co: Company, tested: string | undefined, now: Date): Promise<SignInView> {
  const { id, slug } = co;
  const page: Page = { id, slug, demo: !holdsRealPeople(co.stage), now };
  const [oidc, saml, scim, logsink, codes, exported] = await Promise.all([
    getIntegration(id, "oidc"), getIntegration(id, "saml"), getIntegration(id, "scim"), getIntegration(id, "logsink"),
    secondFactorCount(id), exportStatus(id, now),
  ]);
  return {
    slug, company: co.name, demo: page.demo, tested: tested === "oidc" || tested === "saml" ? tested : null, codes, entraTenantId: co.entraTenantId,
    oidc: await oidcCard(page, oidc),
    saml: await samlCard(page, saml),
    scim: await scimCard(page, scim),
    logsink: await logExportCard(page, logsink, exported),
  };
}

const stateOf = (page: Page, kind: CardKind, row: Row) => cardState(row, { kind, demo: page.demo }, page.now);

/** The settings a card was saved with; null when there are none or they no longer read. */
const savedOf = <T>(row: Row, parse: (raw: unknown) => Parsed<T>): T | null => {
  const parsed = row ? parse(row.settings) : null;
  return parsed?.ok ? parsed.value : null;
};

async function testView(companyId: string, row: Row, sso: boolean): Promise<TestView | null> {
  const t = lastTestOf(row?.account);
  if (!t) return null;
  // An SSO test stores the user id of the matched person; a failed one stores an error code.
  const name = sso && t.ok ? await userNameOf(companyId, t.detail) : null;
  return { at: t.at, ok: t.ok, detail: t.detail, name };
}

async function oidcCard(page: Page, row: Row): Promise<SignInView["oidc"]> {
  const saved = savedOf(row, parseOidcSettings);
  const { buttonText, issuer, clientId, scopes } = saved ?? { buttonText: "", issuer: "", clientId: "", scopes: "openid email profile" };
  return {
    state: stateOf(page, "oidc", row), on: row?.on ?? false, saved: saved !== null, buttonText, issuer, clientId, scopes,
    hasSecret: row?.hasSecret ?? false, redirectUrl: oidcCallbackUrl(companyOrigin(page.slug), page.slug),
    testHref: `${companyPrefix(page.slug)}/login/oidc?test=1`, test: await testView(page.id, row, true),
  };
}

async function samlCard(page: Page, row: Row): Promise<SignInView["saml"]> {
  const { slug, now } = page;
  const origin = companyOrigin(slug);
  const saved = savedOf(row, parseSamlSettings);
  return {
    state: stateOf(page, "saml", row), on: row?.on ?? false, saved: saved !== null,
    buttonText: saved?.buttonText ?? "", metadataUrl: saved?.metadataUrl ?? "",
    entityId: samlEntityId(origin, slug), replyUrl: samlAcsUrl(origin, slug), metadataHref: `${companyPrefix(slug)}/login/saml/metadata`,
    cert: saved ? soonestCert(saved.certExpiresAt, now) : null,
    testHref: `${companyPrefix(slug)}/login/saml?test=1`, test: await testView(page.id, row, true),
  };
}

async function scimCard(page: Page, row: Row): Promise<SignInView["scim"]> {
  const saved = savedOf(row, parseScimSettings);
  const token = saved ? await scimTokenInfo(page.id, saved.tokenId) : null;
  return {
    state: stateOf(page, "scim", row), on: row?.on ?? false, endpoint: `${companyOrigin(page.slug)}/api/scim/${page.slug}/v2`,
    tokenCreatedAt: token?.createdAt.toISOString() ?? null, lastRequestAt: token?.lastUsedAt?.toISOString() ?? null,
    activity: row ? await scimActivity(page.id, page.now) : { added: 0, updated: 0, deactivated: 0 },
  };
}

async function logExportCard(page: Page, row: Row, exported: Awaited<ReturnType<typeof exportStatus>>): Promise<SignInView["logsink"]> {
  const saved = savedOf(row, parseLogExportSettings);
  return {
    state: stateOf(page, "logsink", row), on: row?.on ?? false,
    target: saved?.target ?? "off", host: saved?.host ?? "", port: String(saved?.port ?? 6514), transport: saved?.transport ?? "tls", caPem: saved?.caPem ?? "",
    fileName: `${process.env.LOG_EXPORT_DIR || "/var/log/nextup"}/audit-YYYY-MM-DD.jsonl`,
    lastOkAt: exported.lastOkAt?.toISOString() ?? null, sentToday: exported.sentToday, lastError: exported.lastError,
    test: await testView(page.id, row, false),
  };
}
