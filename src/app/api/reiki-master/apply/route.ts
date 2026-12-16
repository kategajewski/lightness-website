import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { hasValidTurnstileToken, isLikelyAutomatedSubmission } from "@/lib/form-security";
import { isReikiMasterRequestOrigin } from "@/lib/reiki-master-checkout";
import { isReikiMasterSelfServiceConfigured, submitReikiMasterCertificateApplication } from "@/lib/reiki-master-self-service-server";
import { REIKI_MASTER_CERTIFICATE_FORM_MAX_BYTES, ReikiMasterSelfServiceError, type ReikiMasterApplicationIssue } from "@/lib/reiki-master-self-service";

function help(issue: ReikiMasterApplicationIssue) {
  const target = new URL("/reiki-master-program/application-help", env.siteUrl);
  target.searchParams.set("issue", issue);
  return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

async function boundedForm(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new ReikiMasterSelfServiceError("application_details");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.length;
    if (length > REIKI_MASTER_CERTIFICATE_FORM_MAX_BYTES) {
      await reader.cancel();
      throw new ReikiMasterSelfServiceError("certificate_invalid");
    }
    chunks.push(chunk.value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  return new Response(body, { headers: { "Content-Type": request.headers.get("content-type") || "" } }).formData();
}

export async function POST(request: Request) {
  if (!isReikiMasterSelfServiceConfigured()) return help("application_unavailable");
  if (!isReikiMasterRequestOrigin(request, env.siteUrl)) return help("invitation_required");
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > REIKI_MASTER_CERTIFICATE_FORM_MAX_BYTES)) return help("certificate_invalid");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;")) return help("application_details");
  try {
    const form = await boundedForm(request);
    if (isLikelyAutomatedSubmission(form) || !(await hasValidTurnstileToken(form, "reiki_master_apply"))) return help("security_check");
    const result = await submitReikiMasterCertificateApplication(form);
    return NextResponse.redirect(new URL(result.path, env.siteUrl), { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    return help(error instanceof ReikiMasterSelfServiceError ? error.issue : "application_unavailable");
  }
}
