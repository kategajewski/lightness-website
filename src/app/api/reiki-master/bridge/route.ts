import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { hasValidTurnstileToken, isLikelyAutomatedSubmission } from "@/lib/form-security";
import { isReikiMasterRequestOrigin } from "@/lib/reiki-master-checkout";
import { isReikiMasterBridgeApproved, parseReikiMasterBridgeRequest } from "@/lib/reiki-master-bridge";
import { createReikiMasterBridgeCheckout } from "@/lib/reiki-master-bridge-server";

function bridgeHelp(issue: "bridge_unavailable" | "invitation_required" | "security_check" | "bridge_payment_unavailable") {
  const target = new URL("/reiki-master-program/payment-help", env.siteUrl);
  target.searchParams.set("issue", issue);
  return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

export async function POST(request: Request) {
  if (!isReikiMasterBridgeApproved()) return bridgeHelp("bridge_unavailable");
  if (!isReikiMasterRequestOrigin(request, env.siteUrl)) return bridgeHelp("invitation_required");
  try {
    const form = await request.formData();
    if (isLikelyAutomatedSubmission(form) || !(await hasValidTurnstileToken(form, "reiki_master_bridge"))) return bridgeHelp("security_check");
    const result = await createReikiMasterBridgeCheckout(parseReikiMasterBridgeRequest(form));
    if (result.status === "ready") return NextResponse.redirect(result.checkoutUrl, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    if (result.status === "closed") return bridgeHelp("bridge_unavailable");
    // The public return view makes no payment, bonus or Placement claim from a
    // query string. Verified details are delivered through the recorded order.
    return NextResponse.redirect(new URL("/reiki-master-program/bridge-status", env.siteUrl), { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch {
    return bridgeHelp("bridge_payment_unavailable");
  }
}
