# Staged payment care and grace review

No live migration, Stripe call, reminder email, access suspension or certificate action was performed. All four payment-care release flags and the database `payment_care_approved` and `payment_portal_approved` flags are false. The reviewed Stripe portal configuration ID is blank. Installment checkout checks this gate before collecting payment, in addition to the other Master release gates.

## Implemented foundation

`registerReikiMasterPaymentPlan` records the independently verified subscription/customer/mode against a confirmed installment enrollment. It is idempotent and rejects mismatched identities or paid-in-full enrollments. The payment pipeline calls it after verified enrollment and before fulfillment.

`processReikiMasterInvoiceEvent` accepts an independently retrieved invoice plus its signed event type, ID and timestamp. It recognizes the current Stripe `parent.subscription_details.subscription` shape, verifies customer/mode against the registered Master plan and records only known Master invoices. An initial failed subscription-creation payment without enrollment is not treated as enrolled-student delinquency. A known Master paid or recurring invoice whose mapping is not ready must be retried/reconciled; unrelated invoices are ignored.

Failures are keyed by invoice. Duplicate events and retries do not reset the first verified recorded failure or grace date. A paid invoice resolves only that invoice's issue. Current verified paid state can reconcile a stale failure event and cannot be reopened by another stale failure. No late fee is added. Approved alternative arrangements suppress pending reminder proposals and the owner-review queue. Arrangement changes and queue access require an authenticated administrator in server code; ordinary client roles cannot read or execute the underlying records/functions.

The pure message factory supplies the reviewable `payment_failed` dialogue. The invoice processor now invokes a real staged dispatcher after durable failure storage. A service-only SQL claim serializes delivery by invoice and supplies the stored student recipient. The dispatcher calls `sendReikiMasterPaymentFailureEmail` with a fixed authenticated payment-card URL and stable provider idempotency key. Successful sends are marked sent. Ambiguous transport outcomes or abandoned processing leases enter manual review and cannot automatically resend. An expired delivery lease is visible in the owner queue even before the grace date passes. No email was sent during development; approved configuration and sandbox delivery verification are still required.

## Authenticated payment-card flow and review surfaces

`/account/reiki-master-payments` derives the student email from their authenticated session and loads only the matching stored Master subscription/customer/mode. Client form data never supplies a Stripe customer, subscription or arbitrary return URL. The only portal flow is `payment_method_update`. Runtime checks require a separately reviewed active Stripe configuration with every other portal feature disabled and its public login page disabled. Return destinations are fixed server URLs. Card details remain with Stripe.

Stripe's customer-level card update may leave a subscription-specific payment-method override in place. After returning, the student explicitly chooses **Apply My Updated Card**. Server code verifies the new card belongs to that customer, verifies the Master subscription metadata and mode and changes only its payment method and the verified fixed schedule's default payment method. It reads the subscription back before recording completion. Amounts, installment counts, phases and cancellation settings are not changed. Updating a card does not claim an overdue invoice was collected. No direct card information is stored, only provider IDs and a finite account-bound update state.

The shared `ReikiMasterPaymentCard` component is used by the account page and both disabled preview steps in the private review gallery's Ongoing support section. The preview explicitly identifies the separate Stripe-hosted screen. Success copy is rendered from completed stored state, never a forged query-string status.

`/admin/reiki-master-payment-care` provides an authenticated administrator queue for overdue issues and uncertain notification delivery. Kate may approve an alternative arrangement with a private note. This suppresses escalation without changing or forgiving tuition. Access suspensions and restoration remain manual decisions. This page is staged behind the same closed approval gate.

## Grace timing proposal and practical limits

The user specified seven calendar days but no exact trigger clock/cutoff rule. The candidate records the failure's America/New_York date and a `grace_through_date` seven calendar dates later, then queues owner review only after that date has passed. This conservative date-only proposal requires Kate's review. It does not invent an approved cutoff hour and does not automatically penalize a student at a timer boundary.

The queue distinguishes `owner_review_required` from `notification_delivery_needs_review`. No member-access rows, Telegram memberships, live-call links, private bookings or certificates are changed. Telegram cannot be claimed automatically suspended without a separate authorized integration. Kate's possible suspension/restoration policy remains a manual decision until its implementation is explicitly reviewed. An agreed remaining tuition balance is never used as a certification gate here. Approved hardship arrangements suppress queue escalation without silently forgiving or changing the outstanding tuition.

## Files and verification

The pure policy/shape module is `src/lib/reiki-master-payment-care.ts`; trusted server composition is in `reiki-master-payment-care-server.ts` and `reiki-master-payment-portal-server.ts`; database schema/functions are in staged migrations `202612020005_reiki_master_payment_care.sql` and `202612020006_reiki_master_payment_notifications_portal.sql`.

Seventeen isolated service/policy/portal tests passed, plus the original ten native payment-care tests and eight new native notification/portal tests. Native tests cover sixteen concurrent duplicate failures, subscription registrations and notification claims; immutable first failure/grace dates; matching-invoice resolution; stale/racing events; no early date-based escalation; approved arrangements; notification sent/ambiguous/expired states; account-bound finite card-update state and client-role denial. Scoped ESLint and the full combined TypeScript check passed, including the admin queue. Final combined build and sandbox/provider delivery checks remain root's release work. No commits were made by this subtask.

The Master fulfillment claim in migration 0002 was also hardened: an expired processing lease moves to manual review instead of reprovisioning access or potentially resending a recovery link. A native concurrent retry regression verifies no new claim, no second attempt and unchanged enrollment capacity.

Before activation: Kate reviews all screens, messages and the date-only grace proposal; configure/review the payment-only Stripe portal; apply migrations in order; verify signed invoice events, failure delivery, new-card application and matching-invoice settlement using test mode; reconcile uncertain provider deliveries manually. Enable code/database/provider gates only as part of root's separate approved release. The Stripe-hosted UI itself has not yet been opened or visually reviewed.
