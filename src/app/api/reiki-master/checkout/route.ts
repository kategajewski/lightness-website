import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { hasValidTurnstileToken, isLikelyAutomatedSubmission } from "@/lib/form-security";
import { isReikiMasterCheckoutApproved } from "@/lib/reiki-master-enrollment";
import { isReikiMasterRequestOrigin, parseReikiMasterCheckoutRequest } from "@/lib/reiki-master-checkout";
import { createReikiMasterCheckout } from "@/lib/reiki-master-checkout-server";
import { readReikiMasterAgreementForm } from "@/lib/reiki-master-agreement-http";

function paymentHelp(issue: "enrollment_unavailable" | "invitation_required" | "security_check" | "quote_changed" | "payment_unavailable") {
  const target = new URL("/reiki-master-program/payment-help", env.siteUrl);
  target.searchParams.set("issue", issue);
  return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

export async function POST(request: Request) {
  if (!isReikiMasterCheckoutApproved()) return paymentHelp("enrollment_unavailable");
  if (!isReikiMasterRequestOrigin(request, env.siteUrl)) return paymentHelp("invitation_required");
  try {
    const form = await readReikiMasterAgreementForm(request, env.siteUrl);
    if (isLikelyAutomatedSubmission(form) || !(await hasValidTurnstileToken(form, "reiki_master_checkout"))) return paymentHelp("security_check");
    const result = await createReikiMasterCheckout(parseReikiMasterCheckoutRequest(form));
    if (result.status !== "ready") return paymentHelp("enrollment_unavailable");
    return NextResponse.redirect(result.checkoutUrl, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    const message = error && typeof error === "object" && "message" in error ? String(error.message) : "";
    if (message === "Displayed tuition changed; review the current quote") return paymentHelp("quote_changed");
    // Never echo invitation tokens, signed agreement details or Stripe errors.
    return paymentHelp("payment_unavailable");
  }
}
