# Founding cohort enrollment controls

Historical first-stage ledger note. The subsequent admission/reservation migration replaces the post-payment-only allocator; use `2026-12-02-master-admission-reservations.md` and `2026-12-02-master-payment-pipeline.md` for current staged behavior and the proposed finite quote-hold policy. No operational policy or payment activation is approved by these notes.

Staged implementation only. No migration has been applied to production. No payment, email, student access grant or live enrollment has been created.

## Implemented rules

- Server-derived tuition changes from early bird to regular at January 11, 2027, 00:00 Eastern. The full January 10 11:59 PM minute is included.
- New confirmed enrollment stops at January 28, 2027, 00:00 Eastern or twelve confirmed students, whichever happens first.
- The first three eligible confirmed enrollments receive either group Bridge Training at the $111 founding cohort rate or an additional 30-minute private session for students whose qualifying Placements have been verified. Every student retains the separate included 45-minute session.
- The SQL allocator locks the cohort row, verifies a prior approved eligibility review, checks current tuition/deadline/capacity and assigns a unique enrollment number and bonus in one transaction.
- A Checkout session is unique. A reviewer-controlled canonical person key, normalized student email and review are unique within the cohort. Retries or an updated email cannot consume extra seats or bonuses; a different paid Checkout for an already enrolled student is flagged for manual review. The review administrator must map the same person to the same stable key across alias emails. Once enrolled, the key cannot be changed through an edit to the review.
- An inquiry/application, an unverified Checkout session or a browser-provided "paid" flag cannot claim enrollment or a bonus. The server processor independently retrieves and verifies the paid Stripe Checkout before calling the service-role-only allocator.
- An approved eligibility review may identify a student as requiring Bridge Training. Bridge preparation does not have to be completed before Master enrollment/bonus allocation; it must be completed by the approved January 25 deadline before the program begins.

## Release gates and unfinished activation work

All four application-code release flags remain false, including the pre-checkout reservation-workflow flag. The seeded database cohort also has `checkout_approved=false`. Applying the migration or supplying Stripe keys alone does not enable checkout. The browser POST endpoint returns 503 before parsing any payment/eligibility/capacity payload.

Before paid checkout can be activated, implement and test atomic pre-checkout seat holds/reservations and server rechecks. A post-payment capacity lock alone cannot prevent a thirteenth person from being charged. Reservation expiration and asynchronous-payment policy must be chosen before that flow is implemented. Do not turn on the release flags merely because terms text has been approved.

Also required before release: final payment/cancellation/refund terms, final eligibility/Placement guideline verification, authenticated eligibility-review administration, trusted Checkout creation bound to that review, approved agreement evidence, finite installment setup/termination, fulfillment and reconciliation wiring, bonus-delivery workflow and sandbox end-to-end tests. Existing generic Stripe fulfillment has not been changed or activated for this program.

The future review administrator must assign a persistent canonical person key from a verified student identity rather than generate a fresh key for every application. Stripe test/live mode must also be verified against the activation environment before paid enrollment is enabled.

The first-three order is the atomic confirmed-enrollment order after eligibility approval and verification of the first successful payment, not inquiry or Checkout creation order. Later recurring installments do not create new enrollment numbers. Bonus records are allocated entitlements pending delivery, not a claim that a bridge class or private session has already been delivered.

The group-bridge bonus is not automatically converted to private training or applied to recorded education. The approved text names the group option; recorded-option bonus redemption needs a clarified rule if desired. Recorded educational access never verifies alternative Placement delivery.

Refunds, cancellations, seat release, bonus reassignment and reversals are intentionally not automated because those policies are not final. Rows flagged for manual review continue to consume their recorded seat; no bonus is silently reassigned. New delayed payments that cross the tuition/deadline boundary are rejected for manual reconciliation. An already recorded session can be retried idempotently after the deadline.

## Verification

`scripts/test-reiki-master-enrollment.mjs` tests phase boundaries, exact installment totals, fail-closed gates, first-three bonus selection, Stripe verification, no browser claim bypass and error propagation.

`scripts/test-reiki-master-enrollment-sql.mjs` requires isolated native PostgreSQL test dependencies. Set `REIKI_MASTER_SQL_TEST_MODULE_ROOT` to a temporary npm directory containing `embedded-postgres`, or use the default temporary path documented in that test. It runs a new local database only, with independent connections to verify capacity/bonus contention, idempotent retries, duplicate-student handling, deadline/tuition checks, eligibility and public denial.

Local verification: nine rules/processor/endpoint tests and nine native PostgreSQL tests passed. The SQL test used 16 independent local database connections with synthetic students. Targeted ESLint and a full TypeScript check passed. Test dependencies were installed only into a temporary directory; application dependencies were unchanged.
