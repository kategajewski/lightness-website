import "server-only";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe/server";
import { getVerifiedReikiMasterStripeLiveMode } from "@/lib/reiki-master-checkout-server";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { reikiMasterProgram } from "@/lib/reiki-master-program";
import { isReikiMasterBridgeOperationsApproved, type ReikiMasterBridgeArrangementInput, type ReikiMasterBridgeOperationsMode } from "@/lib/reiki-master-bridge-operations";
import type { ReikiMasterBridgeOrder } from "@/lib/reiki-master-bridge";

export type BridgeOperationsOrder = ReikiMasterBridgeOrder & { created_at: string; paid_at: string | null; refunded_cents: number; checkout_attempt: number; status: ReikiMasterBridgeOrder["status"] | "expired" };
export type BridgeOperationsSnapshot = {
  reviews: { id: string; student_name: string; student_email: string }[];
  arrangements: { id: string; review_id: string; bridge_option: string; status: string; appointment_starts_at?: string; preparation_complete_by: string; arrangement_note?: string; reviewed_by?: string }[];
  orders: BridgeOperationsOrder[];
  refundReviews: { id: string; order_id: string; requested_at: string; services_begun: string; written_request: string; facts: Record<string, unknown>; reviewed_by: string }[];
};
type VerifiedCharge = { id: string; object: string; payment_intent?: string | null; amount: number; amount_refunded: number; currency: string; livemode: boolean; paid: boolean };
type VerifiedIntent = { id: string; object: string; status: string; amount_received: number; latest_charge?: VerifiedCharge | string | null };
export type BridgeOperationsSession = {
  id: string; object: string; status: string | null; payment_status: string; mode: string | null; livemode: boolean;
  amount_total: number | null; currency: string | null; expires_at: number; customer_email?: string | null; customer_details?: { email?: string | null } | null;
  payment_intent?: VerifiedIntent | string | null; metadata?: Record<string, string> | null;
};
export type ReikiMasterBridgeOperationsDependencies = {
  approved: (mode: boolean | null) => boolean;
  expectedLiveMode: () => boolean | null;
  administrator: () => Promise<string>;
  now: () => Date;
  loadOrder: (id: string) => Promise<BridgeOperationsOrder | null>;
  retrieveSession: (id: string) => Promise<BridgeOperationsSession>;
  rpc: (name: string, input: Record<string, unknown>) => Promise<unknown>;
};
function uuid(value: string) { if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)) throw new Error("Choose a current Bridge record."); return value; }
function note(value: string) { const text = value.trim(); if (text.length < 10 || text.length > 2000) throw new Error("Describe the reviewed arrangements in 10 to 2,000 characters."); return text; }
function validDate(value: string) { return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value; }
function verifiedSession(session: BridgeOperationsSession, order: BridgeOperationsOrder, live: boolean) {
  const email = (session.customer_details?.email || session.customer_email)?.trim().toLowerCase();
  const metadata = session.metadata || {};
  if (session.id !== order.stripe_checkout_session_id || session.object !== "checkout.session" || session.mode !== "payment" || session.livemode !== live || order.stripe_livemode !== live ||
    metadata.purchaseType !== "reiki_master_bridge" || metadata.cohortId !== REIKI_MASTER_COHORT_ID || metadata.bridgeOrderId !== order.id || metadata.eligibilityReviewId !== order.review_id || metadata.bridgeOption !== order.bridge_option ||
    metadata.agreementVersion !== order.agreement_version || metadata.agreementHash !== order.agreement_hash || session.amount_total !== order.amount_cents || session.currency !== "usd" || email !== order.student_email) throw new Error("The independently retrieved Stripe purchase does not match this Bridge order.");
}

export function createReikiMasterBridgeOperationsService(dependencies: ReikiMasterBridgeOperationsDependencies) {
  async function owner(mode: ReikiMasterBridgeOperationsMode) {
    if (mode !== "test" && mode !== "live") throw new Error("Confirm the payment environment.");
    const live = dependencies.expectedLiveMode();
    if (!dependencies.approved(live) || live === null || live !== (mode === "live")) throw new Error("Bridge operations are closed for this payment environment.");
    const actor = await dependencies.administrator();
    if (!actor) throw new Error("Owner access is required.");
    return { reviewed_by: actor, stripe_livemode: live, cohort_id: REIKI_MASTER_COHORT_ID };
  }
  async function orderFor(id: string, live: boolean) {
    const order = await dependencies.loadOrder(uuid(id));
    if (!order || order.stripe_livemode !== live) throw new Error("This Bridge order is unavailable in the selected environment.");
    return order;
  }
  return {
    async list(mode: ReikiMasterBridgeOperationsMode) {
      const auth = await owner(mode);
      return await dependencies.rpc("list_reiki_master_bridge_operations", auth) as BridgeOperationsSnapshot;
    },
    async saveArrangement(mode: ReikiMasterBridgeOperationsMode, input: ReikiMasterBridgeArrangementInput) {
      const auth = await owner(mode);
      uuid(input.reviewId);
      if (!["private", "recorded"].includes(input.option) || !["pending", "approved", "withdrawn", "delete"].includes(input.status)) throw new Error("Choose a Bridge option and review status.");
      if (!validDate(input.preparationCompleteBy) || input.preparationCompleteBy > reikiMasterProgram.bridgeCompletionDate) throw new Error("Preparation must be completed by January 25, 2027.");
      const appointment = input.appointmentStartsAt?.trim();
      if (input.status === "approved" && (!input.placementGuidelinesChecked || (input.option === "private" && (!appointment || !/(Z|[+-]\d{2}:\d{2})$/.test(appointment) || !Number.isFinite(Date.parse(appointment)) || Date.parse(appointment) <= dependencies.now().getTime() || new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(appointment)) > input.preparationCompleteBy)))) throw new Error("Confirm the teaching guidelines and a future private appointment within the preparation window.");
      return dependencies.rpc("save_reiki_master_bridge_arrangement", { ...auth, review_id: input.reviewId, bridge_option: input.option, status: input.status, appointment_starts_at: appointment || null, preparation_complete_by: input.preparationCompleteBy, arrangement_note: note(input.note), placement_guidelines_checked: input.placementGuidelinesChecked });
    },
    async reconcileExpired(mode: ReikiMasterBridgeOperationsMode, id: string) {
      const auth = await owner(mode);
      const order = await orderFor(id, auth.stripe_livemode);
      if (!["reserved", "checkout_open"].includes(order.status) || !order.stripe_checkout_session_id || order.amount_cents <= 0) throw new Error("Only an attached unpaid Bridge checkout can be reconciled here. An unattached or uncertain checkout requires a separate review.");
      const session = await dependencies.retrieveSession(order.stripe_checkout_session_id);
      verifiedSession(session, order, auth.stripe_livemode);
      const intent = session.payment_intent;
      if (session.status !== "expired" || session.payment_status !== "unpaid" || session.expires_at * 1000 > dependencies.now().getTime() || session.expires_at * 1000 !== Date.parse(order.checkout_expires_at || "") || (intent && (typeof intent === "string" || intent.object !== "payment_intent" || intent.status !== "canceled" || intent.amount_received !== 0))) throw new Error("Stripe has not proved this checkout expired without payment. No order was changed.");
      return dependencies.rpc("reconcile_reiki_master_bridge_checkout", { ...auth, order_id: order.id, checkout_session_id: session.id, checkout_attempt: order.checkout_attempt, provider_status: session.status, payment_status: session.payment_status, amount_cents: session.amount_total, agreement_hash: order.agreement_hash, checkout_expires_at: new Date(session.expires_at * 1000).toISOString() });
    },
    async reopen(mode: ReikiMasterBridgeOperationsMode, id: string) {
      const auth = await owner(mode);
      const order = await orderFor(id, auth.stripe_livemode);
      if (order.status !== "expired") throw new Error("Only a separately reconciled, verified unpaid order may reopen.");
      // SQL rechecks the retained provider evidence, deadlines, eligibility,
      // price, preparation arrangements and launch gates while holding a lock.
      return dependencies.rpc("reopen_reiki_master_bridge_order", { ...auth, order_id: order.id, checkout_attempt: order.checkout_attempt });
    },
    async reviewRefund(mode: ReikiMasterBridgeOperationsMode, input: { orderId: string; requestedAt: string; writtenRequest: string; servicesBegun: "yes" | "no" | "unknown" }) {
      const auth = await owner(mode);
      const order = await orderFor(input.orderId, auth.stripe_livemode);
      if (order.status !== "paid" || !order.stripe_checkout_session_id || order.amount_cents <= 0 || !order.paid_at) throw new Error("A separately paid Bridge purchase is required for a refund review.");
      if (!["yes", "no", "unknown"].includes(input.servicesBegun) || !Number.isFinite(Date.parse(input.requestedAt)) || Date.parse(input.requestedAt) > dependencies.now().getTime()) throw new Error("Record the written request date and whether Bridge services have begun.");
      const session = await dependencies.retrieveSession(order.stripe_checkout_session_id);
      verifiedSession(session, order, auth.stripe_livemode);
      const intent = session.payment_intent;
      const charge = typeof intent === "object" && intent ? intent.latest_charge : null;
      if (session.status !== "complete" || session.payment_status !== "paid" || !intent || typeof intent === "string" || intent.object !== "payment_intent" || intent.status !== "succeeded" || intent.amount_received !== order.amount_cents || !charge || typeof charge === "string" || charge.object !== "charge" || charge.payment_intent !== intent.id || charge.livemode !== auth.stripe_livemode || !charge.paid || charge.amount !== order.amount_cents || charge.currency !== "usd" || !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 || charge.amount_refunded > charge.amount) throw new Error("The independent Bridge payment and refund facts could not be verified.");
      return dependencies.rpc("record_reiki_master_bridge_refund_review", { ...auth, order_id: order.id, checkout_session_id: session.id, requested_at: new Date(input.requestedAt).toISOString(), services_begun: input.servicesBegun, written_request: note(input.writtenRequest), facts: { paid_at: order.paid_at, paid_cents: charge.amount, refunded_cents: charge.amount_refunded, remaining_cents: charge.amount - charge.amount_refunded, charge_id: charge.id, payment_intent_id: intent.id, agreement_version: order.agreement_version, agreement_hash: order.agreement_hash, request_within_14_elapsed_days: Date.parse(input.requestedAt) >= Date.parse(order.paid_at) && Date.parse(input.requestedAt) <= Date.parse(order.paid_at) + 14 * 86400000, policy_decision: "owner_review_required", purchase_scope: "bridge_only" } });
    },
  };
}

const operations = createReikiMasterBridgeOperationsService({
  approved: isReikiMasterBridgeOperationsApproved,
  expectedLiveMode: getVerifiedReikiMasterStripeLiveMode,
  now: () => new Date(),
  async administrator() {
    if (!integrations.supabase) throw new Error("Bridge operations storage is unavailable.");
    const { user } = await getCurrentUserWithAccess();
    if (!user?.email || !isAdminEmail(user.email)) throw new Error("Owner access is required.");
    return user.email.trim().toLowerCase();
  },
  async loadOrder(id) {
    const { data, error } = await createSupabaseAdminClient().from("reiki_master_bridge_orders").select("*").eq("id", id).eq("cohort_id", REIKI_MASTER_COHORT_ID).maybeSingle();
    if (error) throw error;
    return data as BridgeOperationsOrder | null;
  },
  async retrieveSession(id) {
    const stripe = await getStripe();
    if (!stripe) throw new Error("Bridge payment verification is unavailable.");
    return await stripe.checkout.sessions.retrieve(id, { expand: ["payment_intent.latest_charge"] }) as unknown as BridgeOperationsSession;
  },
  async rpc(name, input) {
    const { data, error } = await createSupabaseAdminClient().rpc(name, { p_input: input });
    if (error) throw error;
    return data;
  },
});
export const listReikiMasterBridgeOperations = operations.list;
export const saveReikiMasterBridgeArrangement = operations.saveArrangement;
export const reconcileExpiredReikiMasterBridgeCheckout = operations.reconcileExpired;
export const reopenReikiMasterBridgeOrder = operations.reopen;
export const reviewReikiMasterBridgeRefund = operations.reviewRefund;
