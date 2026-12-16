# Staged admission and checkout reservations

No production migration, Stripe call, email, student access grant or deployment was performed. This implementation remains closed behind the existing four checkout flags, three new admission/workflow flags and the database cohort gate. The final agreement version/hash in the database defaults to null, so applying the migration does not approve terms or collect payments.

## Interfaces

`src/lib/reiki-master-admission.ts` contains the closed admission flags, exact acknowledgment keys, bounded invitation format and shared record types. `reiki-master-admission-server.ts` exports:

- `reviewReikiMasterApplicant({email,studentKey,name?,bridgeRequirement,decision})`, authenticated administrator only.
- `issueReikiMasterInvitation(reviewId)`, authenticated administrator only. Returns a 256-bit raw token once and its private enrollment path; only a SHA-256 digest is stored.
- `loadReikiMasterInvitation(token)`, returning only an approved stored review or null. Self-reported Placement history never establishes eligibility. Private invitation routes must be noindex, dynamic, uncached and use a no-referrer policy.
- `createReikiMasterCheckoutHold({token,paymentOption,agreementVersion,agreementFullName,acknowledgments,stripeLivemode,requestId?})`. Quote, review, exact current document and hash are server-derived. The database independently rechecks them and preserves the accepted name, acknowledgments, document/version and time.
- The checkout request also requires `quotedPricePhase` and `quotedTotalCents` as records of the amount displayed and acknowledged. They are not charge instructions. The RPC receives `ack_price_phase`/`ack_total_cents` and compares them with its independently computed current quote before inserting a new hold. An existing request may resume only if those expectations match its stored quote. A stale page cannot silently authorize a higher regular rate after midnight.
- `attachReikiMasterCheckoutSession`, `expireReikiMasterCheckoutHold` and `finalizeReikiMasterCheckoutHold` for trusted server composition.
- `claimReikiMasterFulfillment(enrollmentId)` and `finishReikiMasterFulfillment(...)` use a five-minute processing lease. Ambiguous email delivery is flagged for manual review without an automatic duplicate send. An expired processing lease also becomes manual review: it cannot reissue access setup or send another recovery link after an uncertain worker crash. A concurrent native regression confirms one attempt and unchanged enrollment capacity. This is a lease foundation, not an exactly-once email guarantee.

Migration `202612020002_reiki_master_admission_reservations.sql` adds service-role-only invitation, reservation and fulfillment tables/functions. It disables the old post-payment-only allocator so callers cannot bypass a prior seat hold. New payment verification must use the hold finalizer.

## Capacity and correctness

The cohort row lock serializes confirmed enrollments and open holds. Confirmed students plus open holds cannot exceed twelve. Retrying the same request or paid session consumes no extra place or bonus. The first three confirmed enrollments receive the bonus based on Kate's reviewed Placement/Bridge requirement. One canonical person key prevents alias-email duplicate seats. An active checkout or confirmed enrollment must be reconciled before its eligibility review can change.

Timed-out or uncertain Stripe sessions continue to consume capacity until the server independently verifies they are expired. A definite no-Checkout-created outcome can release an unattached hold. A timer alone cannot release a still-payable session's seat. A reconciliation/cleanup caller is required before activation; this migration does not schedule one.

Signed/retrieved payment facts must match the hold's session, mode, reviewed identity, quote and agreement hash/version. The quote and phase are fixed at the database's actual reservation-creation time. That reservation must begin before the enrollment cutoff. Under the proposed policy below, payment may complete after a tuition/enrollment boundary if it completes strictly before that already-attached Checkout's finite provider expiry. A delayed webhook uses verified payment completion time, not webhook processing time. Missing expiry evidence is rejected. Only verified server facts may call this service-role finalizer.

## Operational proposal still requiring owner review

The candidate uses a nominal 30-minute reservation plus up to 60 seconds for Stripe's minimum-expiration requirement, a maximum of 31 minutes from reservation creation. **The earlier 31-minute creation blackout has been removed.** A reservation created before the price/enrollment cutoff retains its server-stored quote until that attached Checkout expires, including when the cutoff passes meanwhile. New reservations use the current tuition and stop at the enrollment cutoff. New invitations stop at that cutoff too. Uncertain or still-payable sessions continue to consume capacity; the new policy does not release them or reprice money already charged. **This is a proposed operational rule for Kate's explicit review, not an activation or an approved change to the public deadlines.** `reservationPolicyApproved` and every other release gate remain false.

Proposed student paragraph for the full agreement and visual review:

> When you continue to payment, your selected tuition and a temporary place are held for up to 31 minutes: a 30-minute reservation plus up to one minute for payment-page processing. A checkout reservation created before a tuition or enrollment deadline may be completed at its displayed price until the expiration shown on the payment page, even if the deadline passes meanwhile. New reservations use the current tuition and cannot begin after enrollment closes. Applying or receiving an invitation does not reserve a place.

Invitations currently expire after seven days or the enrollment cutoff, whichever is earlier. That operational default is also for review, not a published enrollment deadline change. The full final agreement and all billing/refund obligations remain subject to approval.

The owner review page includes a separate **Refresh a personal link** form. It loads the canonical stored approved record and issues a fresh time-limited token without changing eligibility, identity, enrollment or bonuses. An enrolled student who still needs Bridge preparation receives a Bridge path and reviewable manual message, not another Master enrollment invitation. An enrolled student with qualifying Placements needs no new purchase link. Earlier tokens for that record are revoked. Link preparation does not send email. Four action tests cover closed/authenticated-administrator gates, trusted identity, enrolled/exempt branching and rejection of mismatched records. The native reservation suite now has sixteen passing tests, including enrolled-student refresh and expired-lease crash handling.

## Validation

Seven isolated TypeScript service tests passed. Fourteen native PostgreSQL tests passed after the operational-policy revision, including sixteen independent connections racing for holds, same-request retries, correct first-three bonuses, exact stored payment totals, tampered agreements/amounts, expiry reconciliation, just-before-price-boundary reservations, payment after a price/enrollment cutoff within the original Checkout expiry, rejection of new late invitations/holds, rejection of expired or missing expiry evidence, delayed on-time payment, fulfillment lease contention and denial of ordinary client roles. Scoped ESLint and the combined TypeScript check are rerun before handoff.
