# Reiki Rising Master Teacher Mentorship

**Historical note, superseded December 2:** Use `2026-12-02-approved-program-decisions.md` for the current approved pricing, dates, capacity, eligibility, practice logs and access policies, and `2026-12-02-master-enrollment-controls.md` for staged payment controls. The unconfirmed-decision lists and proposed bridge rates below describe an earlier review state and must not be reused as current requirements. The working repository is now in `/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-platform`.

Status: local review build, enrollment closed. No deployment, payment creation, database write or email send performed during development.

Source: production `main` at `c403887`, cloned into an isolated branch `codex/reiki-master-mentorship`. The Desktop checkout has unavailable iCloud placeholder files and was not modified. Do not deploy that older checkout over production.

## Review routes

Local review server: http://127.0.0.1:3017/reiki-master-mentorship. This is available only on this computer while the server is running. It has no production credentials, so inquiry submission intentionally returns a helpful storage-unavailable message. Existing account/login routes also require the platform's real environment configuration. Do not enter real customer information into the local test.

- `/reiki-master-mentorship`: noindex sales draft with six curriculum themes and a concise bonus overview, using the existing fonts, rose/cream palette, shared header/footer and approved Kate photography.
- `/reiki-master-mentorship/inquire`: noindex inquiry form and an inline saved-interest confirmation.
- `/library/reiki-master-mentorship`: protected onboarding shell and complete 18-week curriculum/ten-topic bonus outline, requiring exact active `reiki-master-mentorship` access. Earlier Reiki cohorts and admin status alone do not grant this entitlement.

The new sales draft is absent from Courses, navigation and sitemap. No new offer, Stripe price or automatic entitlement mapping has been added. Proposed tuition is display copy only: $1,997 early bird, $2,197 regular and $2,497 installment total.

## What is implemented

The sales draft includes the 18-week structure, 17 one-hour live group sessions, independent Reiki exchange week, private 45-minute Reiki or coaching session, 18-week Telegram support, two business weeks, prerecorded teachings and bonus library. The recent conversation also describes four Ignitions, six Experiences and the Master Practitioner Placement; these remain labeled as proposed curriculum pending final format approval.

The complete 18-week working curriculum was recovered from assistant message `9abf6d59-3207-4b1d-b7a8-c6ba4584bab6` in conversation `6a455f1e-88c4-83ea-a788-be78c4142971`, with the older original teaching outline also read for context. Week 14 has no new module or group live session. On December 2 Kate approved a generous public overview and keeping the teaching blueprint private. The public page no longer imports or renders the full curriculum data. The exact weekly lessons, assignments, Experience/Placement/Ignition sequence and ten individual bonus topics now render only after the student portal's entitlement guard.

The original chat was refreshed on December 2 and contained newer user decisions that supersede the February 8/Monday plan: preparatory content opens January 28, the first live call is February 3 and Monday nights are unavailable. The review draft now uses January 28, 2027 preparatory access and Wednesday, February 3 first live gathering at approximately 7–8 PM Eastern, consistent with the surrounding program context. The full calendar, exchange week dates and graduation date remain unconfirmed; June 2 was an assistant extrapolation. January 19 was accepted for the bridge workshop. Its proposed 7–9 PM time and $222 group/$444 private pricing have not been approved.

Other user decisions remain: tuition payments may continue after the program ends and certificates follow completed, submitted Reiki practice logs. The user wants a six-month Reiki II practice baseline, with discretionary exceptions for their own Reiki Rising students. Exceptions and asynchronous formal Placements have not been verified against the applicable teaching requirements. The user favors a complete bridge package with recorded education; do not promise that recorded/asynchronous Placements qualify for certification.

The newer assistant proposal includes 4-, 6- and 8-month plans with $2,297 early-bird and $2,497 regular totals. The user accepted payments continuing beyond the program, but exact amounts, rounding, billing terms and financing review remain pending. These plans have not been activated. The $3,225 estimated component value remains unsubstantiated and omitted.

The inquiry uses existing `contact_inquiries` storage and owner-forwarding infrastructure with a dedicated inquiry type. It validates and bounds fields on the server, records program-specific contact consent, uses the existing honeypot/timing/Turnstile checks and does not subscribe anyone to marketing. It confirms receipt only after storage succeeds. Email-forwarding failure after a successful save stays a saved result and discourages duplicate submission. Answers and consent survive failed submission. No inquiry grants membership or admission.

Both the checkout page and checkout API reject the new slug. Crafted checkout-success URLs redirect before Stripe confirmation or fulfillment. The portal has honest pending states for schedule, materials, community invitation and private-session booking. Existing checkout/fulfillment behavior for other products is unchanged.

## Decisions still needed

1. Final Holy Fire manual review of the recovered curriculum, sequence, delivery format and requested six-month exceptions/bridge Placement arrangements.
2. Final calendar after the January 28 preparatory opening and February 3 first live call, early-bird deadline, enrollment deadline and maximum cohort size. January 10 early-bird close and January 27 enrollment close were assistant suggestions. "All ten" in the prerequisite discussion does not confirm a ten-person capacity.
3. Required live attendance, make-up rules and Reiki log counts, format, submission process and deadline. Kate has confirmed certification follows completed, submitted logs.
4. Recording/library access period, Telegram response boundaries and private-session booking window. Hosted-program-lifetime lesson access, 12-month eligible replay access and a weeks 12–18 private-session window were assistant recommendations, not user decisions.
5. Refund/cancellation terms, any minimum-enrollment contingency and consent to recording.
6. Final tuition and installment count, amounts, billing dates, total, failed-payment treatment and cancellation obligations after terms review.
7. Approved mentor credentials and any permissioned program-relevant testimonials. None have been invented or imported from a different program.
8. Bridge workshop time, approved pricing, registration/completion deadlines and the permitted catch-up/Placement format. Only the January 19 date is confirmed.

## Eligibility and format review before payment activation

The [ICRT/RMA Standards of Practice](https://www.reiki.org/standards-practice) describe six months of practice at Reiki II before Master training and 15–24 hours of Usui/Holy Fire Master class time depending on group size. The [current online/in-person Master outline](https://www.reiki.org/sites/default/files/resource-files/reikimasterclassoutlinesoip_112624.pdf) is structured as a three-day class. Confirm the requirements that apply to Kate's authorization, the extended weekly format, live/prerecorded teaching split and actual cohort. These sources do not establish approval of this 18-week delivery format or the requested prerequisite exceptions. Do not count business weeks, independent exchange or bonus videos as qualifying core class time without confirmation. Do not assume recent Reiki II graduates qualify for the new cohort.

## Installment review before payment activation

The proposed installment total exceeds regular paid-in-full tuition by $300. That difference needs review before it is offered. [CFPB Regulation Z §1026.4](https://www.consumerfinance.gov/rules-policy/regulations/1026/4/) addresses charges associated with consumer credit; [§1026.2](https://www.consumerfinance.gov/rules-policy/regulations/1026/2/) covers definitions and applicability. Whether those rules or relevant state requirements apply depends on the final arrangement and business circumstances. No legal compliance conclusion has been made. Do not call this plan interest-free or treat four or fewer payments as automatic clearance. No installment schedule or agreement is implemented.

## Payment enrollment and onboarding activation work

After the missing business decisions are supplied, prepare the actual offer options, versioned enrollment agreement, explicit acknowledgments and server-controlled early-bird/enrollment availability. Confirm finite installment termination and the payment total if an approved plan is used. Add a separate Master welcome template with confirmed details; do not reuse the Fall 2026 hardcoded welcome. Only then connect the distinct `accessSlug` and `portalHref` to verified successful-payment fulfillment. Test paid, failed, asynchronous and duplicate webhook paths, account setup, correct portal access and email delivery in a sandbox before launch.

Do not remove the explicit checkout/success guards just because Stripe is configured. First complete the missing payment/terms implementation and tests. The staged inquiry can be reviewed independently of opening paid enrollment, but publishing it still requires Kate's approval.

## Validation and release

Run the new interest/access tests plus the existing Reiki enrollment-pause suite, TypeScript, lint and production build. Browser review must cover desktop/mobile, FAQ keyboard operation, the inquiry path, required fields, error retention and signed-out portal behavior. Success persistence is exercised with mocked storage and email only; production contact storage and actual delivery have not been tested for this new inquiry type.

Before an approved release, refresh production `main`, reconcile any newer changes and retain the `/writing` page and header Writing link without adding Writing to the footer. Smoke-test current Events/detail links, account access, existing checkout/confirmation emails, Writing, Courses and the paused quiz. Keep payments closed until the separate payment activation is approved.

## Completed checks

- All 19 tests pass across `test-reiki-master-interest.mjs`, `test-reiki-master-access.mjs` and `test-reiki-enrollment-pause.mjs`, including the new public/private curriculum check.
- TypeScript and production webpack build pass. Full lint passes with 41 existing image-element warnings; targeted lint on the changed code passes without warnings.
- Built-in browser review completed at desktop 1280 × 720 and mobile 390 × 844, with an additional 320px overflow check. No horizontal page overflow. The opening inquiry button is visible at the tested desktop/mobile heights.
- Verified the sales-to-inquiry link, native required-field checks, clear missing-storage error, retained answers/consent after failure and ability to withdraw consent. Fixed the React action checkbox reset found during this review.
- Verified FAQ activation with the keyboard, loaded hero/mentor images, proposed-only tuition, noindex metadata, Writing in the header and no Writing in the footer.
- The recovered curriculum received a fresh build, TypeScript/lint and all 18 regression tests. Independent source comparison matched every week's title and content: 116 prerecorded items, 52 live-session items, 22 assignment items and ten bonus topics. The only wording changes normalize website punctuation.
- Browser-verified the 18 expandable weeks, keyboard expansion, Week 14's exchange instructions and no-live-class state, Week 17's business workshop, Week 18's graduation/integration and the ten bonus topics. The expanded mobile curriculum has no horizontal overflow at 390px. The updated preview remains local and closed to payments.
- Verified direct checkout and crafted success URLs redirect without implying enrollment. An unconfigured Master portal returns to the closed enrollment overview. Mocked tests cover signed-out and unrelated-cohort denial plus exact active entitlement access.
- Actual Supabase insertion, Turnstile single-use token retry, live authenticated onboarding and email delivery remain to be exercised in an appropriately configured sandbox before publication. No real submission, payment, email send or access grant occurred.

## December 2 public overview revision

Kate approved a generous overview in place of the detailed public syllabus. The six public themes communicate the learning areas and included support without week numbers, lesson lists, assignments or the exact experiential sequence. The bonus section is a short overview rather than ten separate topic descriptions. The full 18-week outline and bonus descriptions render only inside the entitlement-protected portal; no course media or log-submission functionality is implied as released.

Validation: 19 targeted tests, TypeScript, targeted lint, diff checks and a fresh production build pass. The compiled public HTML excludes a representative assignment, the private bonus title and numbered weekly sequence. Browser review confirms six public themes, no weekly disclosures and no horizontal overflow on desktop/mobile. Source tests confirm all assignments remain present for authorized portal access and previous-cohort/signed-out access remains denied.

Asked Kate for the first unresolved decision groups: (1) early-bird deadline, enrollment close and maximum cohort size; (2) missed-session handling and recording/library access duration; (3) practice-log session types, counts and deadline. Other unresolved groups remain support boundaries/private-session window, payment/refund terms and bridge logistics/verified Placement format. Do not ask Kate to repeat the confirmed January 28/February 3 schedule, January 19 bridge date, submitted-log certification basis or permission for installment payments to continue after the program.
