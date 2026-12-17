import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { readReikiMasterAgreementForm, reikiMasterAgreementPrivateHeaders } from "@/lib/reiki-master-agreement-http";
import { isReikiMasterAgreementConfigured, loadReikiMasterAgreementPdf, ReikiMasterAgreementError } from "@/lib/reiki-master-agreement-server";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isReikiMasterAgreementConfigured()) return NextResponse.json({ ok: false, message: "Agreement preparation is not available yet." }, { status: 503, headers: reikiMasterAgreementPrivateHeaders });
  try {
    const form = await readReikiMasterAgreementForm(request, env.siteUrl);
    const pdf = await loadReikiMasterAgreementPdf(form);
    return new Response(new Uint8Array(pdf), { headers: { ...reikiMasterAgreementPrivateHeaders, "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="reiki-rising-selected-agreement.pdf"' } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof ReikiMasterAgreementError ? error.message : "The PDF could not be opened. Prepare your agreement again." }, { status: error instanceof ReikiMasterAgreementError ? error.status : 400, headers: reikiMasterAgreementPrivateHeaders });
  }
}
