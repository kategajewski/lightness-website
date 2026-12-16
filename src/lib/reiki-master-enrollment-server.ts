import "server-only";
import { getStripe } from "@/lib/stripe/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isReikiMasterCheckoutApproved, quoteReikiMasterTuitionForPhase, REIKI_MASTER_COHORT_ID, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";

type VerifiedCheckoutSession = {
  id: string;
  object?: string;
  status?: string | null;
  payment_status?: string;
  currency?: string | null;
  amount_total?: number | null;
  livemode: boolean;
  mode?: string | null;
  metadata: Record<string, string> | null;
  customer_details?: { email?: string | null } | null;
};

type AllocationInput = {
  cohort_id: string;
  review_id: string;
  student_email: string;
  checkout_session_id: string;
  stripe_livemode: boolean;
  payment_option: ReikiMasterPaymentOption;
  price_phase: string;
  total_tuition_cents: number;
  initial_paid_cents: number;
};

type ProcessorDependencies = {
  checkoutApproved: () => boolean;
  retrieveCheckout: (sessionId: string) => Promise<VerifiedCheckoutSession>;
  allocate: (input: AllocationInput) => Promise<Record<string, unknown>>;
};

// Dependencies are supplied by trusted server code, never by request payloads.
// Tests exercise the future verification path with synthetic Stripe sessions.
export function createReikiMasterEnrollmentProcessor(dependencies: ProcessorDependencies) {
  return async function confirmEnrollment(checkoutSessionId: string) {
    if (!dependencies.checkoutApproved()) return { status: "closed", reason: "approval_pending" } as const;
    if (!/^cs_(?:test_|live_)?[A-Za-z0-9_]+$/.test(checkoutSessionId)) throw new Error("Invalid checkout session reference");
    const session = await dependencies.retrieveCheckout(checkoutSessionId);
    const metadata = session.metadata ?? {};
    if (session.id !== checkoutSessionId || session.object !== "checkout.session" ||
        session.status !== "complete" || session.payment_status !== "paid" || session.currency !== "usd" ||
        metadata.purchaseType !== "reiki_master_program" || metadata.cohortId !== REIKI_MASTER_COHORT_ID) {
      throw new Error("Verified paid Master Teacher checkout is required");
    }
    const reviewId = metadata.eligibilityReviewId;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reviewId ?? "")) {
      throw new Error("A prior eligibility review is required");
    }
    const option = metadata.paymentOption as ReikiMasterPaymentOption;
    if (metadata.pricePhase !== "early_bird" && metadata.pricePhase !== "regular") throw new Error("Invalid checkout tuition phase");
    const quote = quoteReikiMasterTuitionForPhase(option, metadata.pricePhase);
    const expectedMode = quote.installmentCount === 1 ? "payment" : "subscription";
    const email = session.customer_details?.email?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        session.mode !== expectedMode || session.amount_total !== quote.initialPaymentCents ||
        metadata.pricePhase !== quote.phase || metadata.tuitionTotalCents !== String(quote.totalCents)) {
      throw new Error("Checkout tuition does not match the server-written quote");
    }
    // SQL rejects new stale-price/late enrollments using its own clock, while
    // a retry of a previously recorded verified session stays idempotent.
    const enrollment = await dependencies.allocate({
      cohort_id: REIKI_MASTER_COHORT_ID,
      review_id: reviewId,
      student_email: email,
      checkout_session_id: session.id,
      stripe_livemode: session.livemode,
      payment_option: option,
      price_phase: quote.phase,
      total_tuition_cents: quote.totalCents,
      initial_paid_cents: quote.initialPaymentCents,
    });
    return { status: "recorded", enrollment } as const;
  };
}

export const confirmReikiMasterEnrollment = createReikiMasterEnrollmentProcessor({
  checkoutApproved: isReikiMasterCheckoutApproved,
  async retrieveCheckout(sessionId) {
    const stripe = await getStripe();
    if (!stripe) throw new Error("Stripe is unavailable");
    return await stripe.checkout.sessions.retrieve(sessionId);
  },
  async allocate(input) {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase.rpc("record_reiki_master_enrollment", { p_input: input });
    if (error) throw error;
    if (!data || typeof data !== "object") throw new Error("Enrollment was not recorded");
    return data as Record<string, unknown>;
  },
});
