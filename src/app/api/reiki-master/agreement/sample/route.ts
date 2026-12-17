import { createReikiMasterAgreementPdf } from "@/lib/reiki-master-agreement-pdf";
import { getReikiMasterAgreementSnapshot } from "@/lib/reiki-master-admission-server";
import { createReikiMasterSelectedAgreement } from "@/lib/reiki-master-selected-agreement";
import { reikiMasterAgreementPrivateHeaders } from "@/lib/reiki-master-agreement-http";
import type { ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const local = (value: string) => { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.username && !url.password; };
    if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.REIKI_MASTER_REVIEW_PREVIEW !== "true" || !process.env.NEXT_PUBLIC_SITE_URL || !local(process.env.NEXT_PUBLIC_SITE_URL) || !local(request.url)) return new Response(null, { status: 404 });
    const url = new URL(request.url);
    const option = (url.searchParams.get("paymentOption") ?? "plan-6") as ReikiMasterPaymentOption;
    const phase = url.searchParams.get("phase") ?? "early_bird";
    if (!["full", "plan-4", "plan-6", "plan-8"].includes(option) || !["early_bird", "regular"].includes(phase)) return new Response(null, { status: 400 });
    const now = new Date();
    const selected = createReikiMasterSelectedAgreement({ baseAgreement: getReikiMasterAgreementSnapshot(), student: { fullName: "Alex Example", email: "alex@example.test", address: { line1: "123 Sample Lane", line2: "", city: "Patchogue", region: "NY", postalCode: "11772", country: "United States" } }, paymentOption: option, phase: phase as "early_bird" | "regular", preparedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 15 * 60000).toISOString() });
    const pdf = await createReikiMasterAgreementPdf({ document: JSON.stringify(selected), version: selected.version, stage: "prepared" });
    return new Response(new Uint8Array(pdf), { headers: { ...reikiMasterAgreementPrivateHeaders, "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="sample-selected-agreement.pdf"' } });
  } catch { return new Response(null, { status: 400, headers: reikiMasterAgreementPrivateHeaders }); }
}
