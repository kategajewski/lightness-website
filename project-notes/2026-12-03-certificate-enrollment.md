# Certificate enrollment and eligibility questions

## Approved user direction

The primary path is required Reiki II certificate upload plus training questions, then tuition and agreement, then secure payment. There is no wait for a routine personal invitation from Kate. Upload collection and student attestation must not be described as certificate verification.

Kate confirmed six months of Reiki II practice by January 28, 2027, with a practice-period exception for her Reiki Rising students. The standard completion cutoff is July 28, 2026 inclusive. A recent Reiki Rising applicant must match an existing active Reiki I & II course record through the server. A browser checkbox alone does not grant this exception.

Kate then clarified explicitly that Reiki Rising students must still have and upload their certificates. The exception never waives a file. New payment holds through either automatic enrollment or an older owner invitation require stored private certificate evidence. Confirmed historical payment retries are preserved.

## Experience

/reiki-master-program/inquire now shows the required certificate form and three stages: certificate/training, tuition/agreement, secure payment. Fields capture name, email, completed level, teacher/lineage, Reiki II completion date, Holy Fire Level I & II history and unchecked accuracy/contact acknowledgments. Files are PDF/JPG/PNG up to 3 MiB. Teacher/lineage and history are student-provided, not independently authenticated by the upload.

/reiki-master-program/questions is a separate path for students without certificates or unsure they qualify. It captures a message and email/phone preference, requiring a phone number only for phone replies. It saves before the existing owner notification and never creates admission, payment or access. No automatic student receipt is promised on this path.

The gallery uses the same disabled forms for review. Standard paid-enrollment email is the confirmed welcome with retained agreement; Bridge confirmations and failed-payment notices remain separate. Owner application receipts/invitations are labeled as optional follow-up rather than normal enrollment steps.

## Private evidence and operational details

The staged eighth migration adds a private service-only certificate bucket and application ledger. A dedicated server-only token secret generates stable retry links. The same certificate file under a different email requires reconciliation rather than creating another student. All code and database release gates stay closed until the new flow and actual integrations are reviewed/tested.

Owner downloads require administrator access and return an attachment only, with cohort, size, media signature and hash checks. Certificates are not emailed or exposed through public URLs. Private enrollment paths suppress Google tags and private referrers. Native form pages use same-origin referrer policy so strict Origin validation works while cross-site path referrers are suppressed.

The browser/provider integration test still needs to verify actual storage upload, metadata, native form Origin, admission link, payment and email/account delivery in a test environment. Local synthetic tests are not that verification. No real certificate, message, payment, hosted migration or deployment was performed.

## Production reconciliation

Freshly fetched origin/main at 8231f9f was merged into the isolated candidate. It adds the December 2 final class replay. Its 28 existing playback/access regression tests passed. The candidate must preserve this production update on release.

## Final local verification

The combined Master, tracking and Reiki replay suite passed 275 tests with no failures or skips, including ten PostgreSQL migration-chain cases. Scoped lint and the production build passed. Browser review confirmed the shared upload field is required, the Reiki Rising exception is limited to practice duration, self-service tuition wording avoids claiming Kate verified the certificate and the questions form requires a phone number only when phone is selected. Preview submission and payment remained disabled.

The actual private enrollment page rendered no Google tracking scripts and used noindex/nofollow with same-origin referrers. The shared Writing header link remained present and Writing was absent from the footer. Screenshots are saved in outputs/master-review/certificate-form.jpg, contact-phone.jpg and tuition-self-service.jpg. The gallery was left open for Kate's review.

## Paid-student email and completion audit

Kate asked whether every flow had been checked from front to back. The answer is no for the connected provider journey: 275 local tests and browser review do not establish actual upload, Stripe test payment, inbox delivery and successful account login. Those integration checks and final publication approval remain necessary. The student home contains guidance and the outline, with media, meeting/community links, booking and log submission still to be supplied before their scheduled use.

The actual fulfillment processor provisions program access then calls the welcome delivery adapter. It sends one welcome with the retained enrollment agreement as a text attachment. The standalone payment_confirmed and agreement_copy message variants are review drafts and are not additional automatic sends from this path. Separate optional Bridge purchases and payment-failure notices have their own adapters. No real email has been sent.

Kate confirmed that new students must follow the previous cohort's secure password reset/create-password process. The account-link audit found that existing accounts were also being given a recovery link. This is now corrected: newly created accounts receive the same /portal-setup → POST continue → /create-password flow in their welcome email, while existing accounts retain their current password and use the protected student-home link. Master and Bridge reject unknown account status or missing new-account setup evidence. No additional setup email is promised. Both variants can be selected in the review gallery and appear in the generated review guide.

Password setup, reset and auth callback paths, plus the Master payment-account page, now suppress marketing tags and private referrers. These paths have private/no-store, noindex and same-origin response headers. No actual password was entered or changed. Separate Stripe receipt settings remain unverified, so the unused confirmation draft no longer promises a separate receipt.

After these changes, all 280 local Master, tracking and replay tests passed. The focused account/Bridge suite and TypeScript passed. Final build and lint passed. Connected provider verification remains outstanding.
