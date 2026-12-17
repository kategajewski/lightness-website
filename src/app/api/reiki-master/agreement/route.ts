import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { isLikelyAutomatedSubmission } from "@/lib/form-security";
import { readReikiMasterAgreementForm, reikiMasterAgreementPrivateHeaders } from "@/lib/reiki-master-agreement-http";
import { isReikiMasterAgreementConfigured, prepareReikiMasterAgreement, ReikiMasterAgreementError } from "@/lib/reiki-master-agreement-server";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isReikiMasterAgreementConfigured()) return NextResponse.json({ ok: false, message: "Agreement preparation is not available yet." }, { status: 503, headers: reikiMasterAgreementPrivateHeaders });
  try {
    const form = await readReikiMasterAgreementForm(request, env.siteUrl);
    if (isLikelyAutomatedSubmission(form)) return NextResponse.json({ ok: false, message: "Refresh the page and complete your agreement details." }, { status: 400, headers: reikiMasterAgreementPrivateHeaders });
    const draft = await prepareReikiMasterAgreement(form);
    return NextResponse.json({ ok: true, draft }, { headers: reikiMasterAgreementPrivateHeaders });
  } catch (error) {
    const known = error instanceof ReikiMasterAgreementError;
    return NextResponse.json({ ok: false, message: known ? error.message : "Your agreement could not be prepared. Review your details and try again.", ...(known && error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}) }, { status: known ? error.status : 400, headers: reikiMasterAgreementPrivateHeaders });
  }
}
