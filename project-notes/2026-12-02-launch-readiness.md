# Reiki Rising Master Program launch readiness

## Current decision

Kate approved the optional Bridge explanation, but still wants to review the remaining funnel, emails and agreements before launch. She then changed the primary enrollment path to certificate upload + training questions → tuition/agreement → payment. This supersedes the earlier owner-review/invitation-first path.

All students must upload their Reiki II certificate, including Kate's Reiki Rising students. Six months of Reiki II practice by January 28, 2027 is required, with an exception for existing Reiki Rising students matched to trusted course records. That exception applies only to practice duration. Bridge remains optional for enrollment and certification. Program duration is confirmed as 18 weeks, 17 live classes and one exchange week, ending June 2.

## Review

Private gallery: http://127.0.0.1:3017/reiki-master-program/review
Enrollment form: http://127.0.0.1:3017/reiki-master-program/inquire
Eligibility questions: http://127.0.0.1:3017/reiki-master-program/questions
Full wording/agreements: outputs/master-review/Review guide.md

The gallery uses actual shared forms with submission disabled. The secure hosted Stripe payment/card screens have not been verified in a configured sandbox. The full student home is available through the local-only review link. Lesson media, Telegram invitation, session booking and log tools remain unreleased; they need preparation by their scheduled use.

## Written and locally checked

- Certificate form and private storage/ledger, training-date rule and trusted course-record exception.
- Separate email/phone questions path, saving before owner notification.
- Versioned retained agreement, exact tuition and finite installment schedules.
- Atomic 12-place checkout reservations, deadlines and first-three allocation.
- Dedicated signed payment fulfillment, correct account entitlement and welcome delivery lease.
- Optional separate Bridge purchase/agreement/access and owner review operations.
- Payment care, reminder leases and account-bound card update.
- Owner certificate attachments and payment/welcome reconciliation view.

Upload collection does not verify certificate authenticity. New self-service Holy Fire history is declared by the student. Bonus benefits remain unchanged and no swap/refund/reassignment policy was invented. Automatic enrollment must not claim Kate personally reviewed the document.

## Why payment is off

The code is staged and local checks pass, but this candidate has no configured Supabase/Stripe/email/Turnstile credentials and no actual hosted test purchase has been completed. The production Vercel configuration is not yet verified for this new flow. Stripe money mode remains unset and code/database release gates are closed.

The hold is practical: prove that a real test-mode purchase records the accepted agreement, charges the correct amount, applies capacity/bonus rules, delivers the correct email and grants the correct account access. Installments additionally require verified finite schedules, final cents, automatic ending, failure notices and card updates. A paid-in-full launch does not depend on the card-update configuration, but the intended full launch still includes all approved payment options.

## Remaining before live payment

1. Kate reviews the revised certificate flow, contact path, actual email wording and proposed agreements. Master agreement is 2026-12-03-proposed-5; Bridge agreement is 2026-12-02-bridge-proposed-3. The proposed checkout reservation of up to 31 minutes still requires final agreement approval.
2. Configure test credentials, dedicated self-enrollment token secret, dedicated payment webhook secrets, private certificate storage, email delivery, form security and the payment-method-update portal configuration. Apply the staged migration chain to the test database.
3. Complete the connected upload → agreement → Stripe test purchase → welcome/account journey, including missing/invalid certificates, Reiki Rising exception, duplicate submission, capacity, bonuses and failed/duplicate payment events. Verify the email attachment and account sign-in manually.
4. Verify the payment plans and optional Bridge branches separately. Unconfirmed alternative Placement delivery stays closed and does not block Master enrollment.
5. Prepare actual production configuration, recheck the newest production branch, complete release safeguards and obtain final deployment/activation approval.

No confirmed new licensing requirement is being used as a blanket development blocker. Earlier statutory applicability analysis remains separate from these operational steps.

## Source and environment

Origin/main was refreshed to 8231f9f and merged, preserving the latest final class replay. The new production replay's 28 regressions passed. Recheck before eventual publication. The workspace-owned runtime is work/reiki-master-runtime; the repository's ignored node_modules symlink points there. The private preview listens only on 127.0.0.1:3017.

No production migration, deployment, real student message, real certificate upload, charge or student access change has occurred. There is no additional marketing funnel required for launch; the questions and optional Bridge paths support the principal enrollment path.
