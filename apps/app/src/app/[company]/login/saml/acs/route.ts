// SAML sign-in, step 2: the identity provider POSTs the signed response here.
// Thin on purpose - the flow is src/server/identity/saml.ts.
import { NextResponse, type NextRequest } from "next/server";
import { isValidSlug } from "@/features/auth/request";
import { companyOrigin } from "@/features/tenant/urls";
import { loginErrorUrl } from "@/server/identity/finish";
import { finishSamlLogin } from "@/server/identity/saml";
import { BODY_MAX, readBytes } from "@/server/request-body";

type Ctx = { params: Promise<{ company: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  const { company } = await params;
  if (!isValidSlug(company)) return new NextResponse(null, { status: 404 });
  const origin = companyOrigin(company);
  const body = await readBytes(request, BODY_MAX.saml).catch(() => new Uint8Array());
  // The same answer as for a response that is too long for the SAML check.
  if (body === null) return NextResponse.redirect(new URL(loginErrorUrl(company, "invalid_response"), origin), 303);
  const form: Record<string, string> = {};
  try {
    const type = request.headers.get("content-type");
    const sent = new Response(body, { headers: type ? { "content-type": type } : {} });
    for (const [k, v] of (await sent.formData()).entries()) if (typeof v === "string") form[k] = v;
  } catch {
    // not a form: handled below as an empty one
  }
  const to = await finishSamlLogin(company, origin, form);
  // 303: the browser follows a POST with a GET.
  return NextResponse.redirect(new URL(to, origin), 303);
}
