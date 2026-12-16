import { notFound } from "next/navigation";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";
import { getVerifiedReikiMasterStripeLiveMode } from "@/lib/reiki-master-checkout-server";
import { isReikiMasterBridgeOperationsApproved } from "@/lib/reiki-master-bridge-operations";
import { listReikiMasterBridgeOperations, type BridgeOperationsSnapshot } from "@/lib/reiki-master-bridge-operations-server";
import { formatReikiMasterMoney } from "@/lib/reiki-master-program";
import { saveBridgeArrangement, reconcileBridgeCheckout, reopenBridgeCheckout, inspectBridgeRefund } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Private Reiki Rising Bridge Operations", robots: { index: false, follow: false }, referrer: "same-origin" as const };
const panel = "rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-8";
const field = "mt-2 block w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-bg)] p-3 text-[var(--color-text)] disabled:opacity-60";
const stamp = (value: string | null | undefined) => value ? new Date(value).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }) + " ET" : "Not recorded";

export default async function ReikiMasterBridgeOperationsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!integrations.supabase) notFound();
  const { user } = await getCurrentUserWithAccess();
  if (!user?.email || !isAdminEmail(user.email)) notFound();
  let live: boolean | null = null;
  try { live = getVerifiedReikiMasterStripeLiveMode(); } catch { /* mode stays unavailable */ }
  const enabled = isReikiMasterBridgeOperationsApproved(live);
  const mode = live === true ? "live" : "test";
  let snapshot: BridgeOperationsSnapshot = { reviews: [], arrangements: [], orders: [], refundReviews: [] };
  let unavailable = false;
  if (enabled) {
    try { snapshot = await listReikiMasterBridgeOperations(mode); } catch { unavailable = true; }
  }
  const ready = enabled && !unavailable;
  const { notice } = await searchParams;
  return <PageShell eyebrow="Private owner operations" title="Bridge preparation and purchase review." description="Confirm individual preparation arrangements, reconcile expired checkouts and review Bridge refund facts independently from Master Program tuition.">
    <div role="note" className="rounded-[22px] border border-[var(--color-line)] bg-[var(--color-rose-soft)] p-6">
      <strong>{ready ? `${mode === "test" ? "Test" : "Live"} environment verified. Owner controls are available.` : "Bridge operations remain closed pending review and setup."}</strong>
      <p className="mt-3">Test records cannot authorize live purchases. Every action checks owner access and the selected payment environment again. This screen does not send emails, move money or change Master enrollment.</p>
      {unavailable && <p className="mt-3" role="alert">The operations ledger could not be loaded. No changes can be made until storage and its release settings are ready.</p>}
    </div>
    {notice === "saved" && <p role="status" className={panel}>The review was saved. Payment and refund facts remain separate from Master tuition.</p>}
    {notice === "blocked" && <p role="alert" className={panel}>The action was held for review. Check owner access, payment mode, teaching approvals, record status and dates. Paid, processing, unattached or uncertain checkouts cannot be reset here.</p>}
    <section className={panel} aria-labelledby="bridge-arrangements"><h2 id="bridge-arrangements" className="display-section-title">Private and recorded arrangements.</h2><p className="mt-4 text-[var(--color-muted)]">Approve a specific preparation plan after checking the applicable teaching guidelines. A recorded lesson does not replace a required Placement. Existing arrangements linked to any purchase are retained for review.</p>
      <form action={saveBridgeArrangement} className="mt-6 grid gap-5 sm:grid-cols-2"><input type="hidden" name="mode" value={mode} /><fieldset disabled={!ready} className="contents"><legend className="sr-only">Bridge arrangement review</legend>
        <label>Reviewed student<select name="reviewId" required className={field}><option value="">Choose a reviewed student</option>{snapshot.reviews.map((review) => <option key={review.id} value={review.id}>{review.student_name || review.student_email} · {review.student_email}</option>)}</select></label>
        <label>Bridge option<select name="option" className={field}><option value="private">Private appointment · $222</option><option value="recorded">Recorded education with reviewed Placements · $111</option></select></label>
        <label>Review status<select name="status" className={field}><option value="pending">Save pending arrangements</option><option value="approved">Approve reviewed arrangements</option><option value="withdrawn">Withdraw unused arrangements</option><option value="delete">Delete an unused pending record</option></select></label>
        <label>Complete preparation by<input type="date" name="preparationCompleteBy" required defaultValue="2027-01-25" max="2027-01-25" className={field} /></label>
        <label className="sm:col-span-2">Private appointment with time zone<input name="appointmentStartsAt" placeholder="2027-01-22T14:00:00-05:00" className={field} /><span className="mt-2 block text-sm text-[var(--color-muted)]">Required for a private approval. Include -05:00 for Eastern Standard Time or Z for UTC.</span></label>
        <label className="sm:col-span-2">Placement and preparation arrangements<textarea name="note" required minLength={10} maxLength={2000} rows={4} className={field} /></label>
        <label className="flex items-start gap-3 sm:col-span-2"><input type="checkbox" name="placementGuidelinesChecked" value="yes" className="mt-1 size-5 shrink-0" /><span>I have verified that this individual plan follows the applicable Holy Fire III teaching guidelines. The formal delivery method has been approved before I mark this arrangement approved.</span></label>
        <button type="submit" className="button-pill justify-self-start">Save arrangement review</button>
      </fieldset></form>
      <div className="mt-8 space-y-4">{snapshot.arrangements.map((arrangement) => <details key={arrangement.id} className="rounded-xl border border-[var(--color-line)] p-4"><summary className="cursor-pointer font-bold">{snapshot.reviews.find((review) => review.id === arrangement.review_id)?.student_email || arrangement.review_id} · {arrangement.bridge_option} · {arrangement.status}</summary><p className="mt-3 whitespace-pre-wrap">{arrangement.arrangement_note}</p><p className="mt-3 text-sm">Preparation: {arrangement.preparation_complete_by}. Appointment: {stamp(arrangement.appointment_starts_at)}. Reviewed by: {arrangement.reviewed_by || "Pending"}.</p><p className="mt-3 text-sm text-[var(--color-muted)]">Select this student and option above to update an unused record. Approved and withdrawn history remains in the owner audit.</p></details>)}</div>
    </section>
    <section aria-labelledby="bridge-orders"><h2 id="bridge-orders" className="display-section-title">Separate Bridge purchases.</h2><p className="mt-4 max-w-3xl text-[var(--color-muted)]">Reconciliation retrieves Stripe facts before changing an order. Only an expired unpaid checkout with no uncertain payment can be marked expired. Reopening is a separate choice and checks current deadlines, tuition and arrangements. An old expired checkout is retained in the history.</p>
      <div className="mt-6 space-y-6">{!snapshot.orders.length && <p className={panel}>No Bridge purchases are available in this environment.</p>}{snapshot.orders.map((order) => <article key={order.id} className={panel}><h3 className="display-card-title">{order.student_email}</h3><p className="mt-3">{order.bridge_option} · {formatReikiMasterMoney(order.amount_cents)} · {order.status} · Checkout attempt {order.checkout_attempt}</p><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="font-bold">Payment received</dt><dd>{stamp(order.paid_at)}</dd></div><div><dt className="font-bold">Checkout expiry</dt><dd>{stamp(order.checkout_expires_at)}</dd></div><div><dt className="font-bold">Verified refunded amount</dt><dd>{formatReikiMasterMoney(order.refunded_cents)}</dd></div><div><dt className="font-bold">Bridge agreement</dt><dd>{order.agreement_version}</dd></div></dl>
        <details className="mt-5"><summary className="cursor-pointer font-bold">Read the retained Bridge agreement</summary><p className="mt-4 whitespace-pre-wrap text-sm">{order.agreement_document}</p></details>
        {["reserved", "checkout_open"].includes(order.status) && <form action={reconcileBridgeCheckout} className="mt-5"><input type="hidden" name="mode" value={mode} /><input type="hidden" name="orderId" value={order.id} /><button disabled={!ready || !order.stripe_checkout_session_id} className="button-pill button-pill-secondary">Verify an expired unpaid checkout</button><p className="mt-3 text-sm text-[var(--color-muted)]">An open checkout is left unchanged. A checkout without an attached provider ID requires a separate investigation.</p></form>}
        {order.status === "expired" && <form action={reopenBridgeCheckout} className="mt-5"><input type="hidden" name="mode" value={mode} /><input type="hidden" name="orderId" value={order.id} /><button disabled={!ready} className="button-pill button-pill-secondary">Reopen this verified unpaid order</button><p className="mt-3 text-sm text-[var(--color-muted)]">This does not charge the student. The student must return through a current invitation and accept the displayed Bridge purchase before opening a new payment page.</p></form>}
        {order.status === "paid" && <details className="mt-6"><summary className="cursor-pointer font-bold">Review a written Bridge refund request</summary><p className="mt-4 text-sm text-[var(--color-muted)]">This records the request, service-start information and independently retrieved Bridge charge facts. It does not decide eligibility, submit a refund or change student access. The proposed 14-day policy and any exception require Kate’s review under the agreed terms and applicable law.</p><form action={inspectBridgeRefund} className="mt-5 grid gap-5"><input type="hidden" name="mode" value={mode} /><input type="hidden" name="orderId" value={order.id} /><label>Written request received at, with time zone<input name="requestedAt" required placeholder="2027-01-05T11:00:00-05:00" className={field} /></label><label>Have services for this Bridge purchase begun?<select name="servicesBegun" className={field}><option value="unknown">Still needs review</option><option value="no">No</option><option value="yes">Yes</option></select></label><label>Written request and owner notes<textarea name="writtenRequest" minLength={10} maxLength={2000} required rows={4} className={field} /></label><button disabled={!ready} className="button-pill justify-self-start">Retrieve facts and save refund review</button></form>{snapshot.refundReviews.filter((review) => review.order_id === order.id).map((review) => <div key={review.id} className="mt-5 rounded-xl border border-[var(--color-line)] p-4 text-sm"><p>Request: {stamp(review.requested_at)}. Bridge services begun: {review.services_begun}. Reviewed by {review.reviewed_by}.</p><p className="mt-3 whitespace-pre-wrap">{review.written_request}</p><p className="mt-3">Verified charge {formatReikiMasterMoney(Number(review.facts.paid_cents))}; already refunded {formatReikiMasterMoney(Number(review.facts.refunded_cents))}; remaining {formatReikiMasterMoney(Number(review.facts.remaining_cents))}. This review concerns Bridge Training only.</p></div>)}</details>}
      </article>)}</div>
    </section>
    <Link href="/admin/reiki-master" className="button-pill self-start">Back to Master Enrollment</Link>
  </PageShell>;
}
