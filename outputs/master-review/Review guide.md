# Reiki Rising: design and wording review

Prepared for Kate, updated December 15, 2026. Confirmed schedule: 18 weeks, 17 live classes and one independent exchange week. Week 1 includes the January 28 prep video and February 3 opening class; graduation is June 2. Enrollment path: certificate and training details → tuition and agreement → secure payment. Six months of Reiki II practice is required by January 28, 2027, with an exception for Kate’s Reiki Rising students matched to existing student records. This exception is only for the practice period: every student, including Reiki Rising students, must upload their certificate. Students without a certificate or unsure about eligibility can contact Kate and choose email or phone for her reply. Proposed review copy only. The candidate remains unpublished. The connected tests below use isolated services, synthetic student details and Kate’s selected inbox. No real charge or live student enrollment occurred.

[Interactive nine-step review](http://127.0.0.1:3017/reiki-master-program/review) · [Sales page](http://127.0.0.1:3017/reiki-master-program) · [Application](http://127.0.0.1:3017/reiki-master-program/inquire) · [Full student home](http://127.0.0.1:3017/reiki-master-program/review/student-home)

These links use the private review server on this computer. [Supporting screens and responses](http://127.0.0.1:3017/reiki-master-program/review/screens) · [Disabled password creation preview](http://127.0.0.1:3017/reiki-master-program/review/password). Stripe controls its hosted payment and card-entry screens. Both the paid-in-full sandbox presentation and an actual six-payment sandbox enrollment have been checked. Account links in the sample wording below are placeholders. New students receive an individual secure password setup link within the welcome email; existing students use their usual login.

## Calendar and connected-test update

[Complete class calendar](http://127.0.0.1:3017/reiki-master-program/participation#master-class-calendar-title) · [Master calendar download](http://127.0.0.1:3017/api/calendar/reiki-master-program) · [Separate optional Bridge calendar](http://127.0.0.1:3017/api/calendar/reiki-master-program?training=bridge)

The calendar shows all 18 weeks, the 17 Wednesday gatherings and the April 29–May 5 exchange week. Its download keeps 7–8 PM Eastern across daylight saving time. Bridge Training has a separate optional download. Meeting-provider links will be shared closer to the gatherings.

The isolated test saved a clearly marked synthetic certificate privately and verified its retained bytes. The actual tuition page displayed the correct 4, 6 and 8-payment early bird schedules, each totaling $2,297. The original $1,997 paid-in-full sandbox checkout was reviewed and expired without payment.

A subsequent actual six-payment sandbox checkout succeeded: five payments of $382.83 plus a final $382.85, totaling $2,297. Its schedule is configured to end after the final payment. Stripe labels the installment button “Subscribe”; the checkout also explains the fixed tuition commitment and that the plan does not renew. The automatic completion created one test enrollment, one student account and one Master access grant. One welcome was sent, with the accepted agreement attached, and Resend marked it Delivered to kate@bethelightness.com.

Kate confirmed receiving the original welcome and completed password creation herself. The delivered setup link opened its confirmation page before continuing to Create Password. The authenticated account and protected Master portal were then checked. A separate ordinary student test proved that Bridge access alone does not open the Master portal, while a successful Master payment does. Existing students keep their current login and do not receive an unnecessary password reset.

An initial paid-invoice event arrived before checkout registration and returned the intended retryable error. Replaying that same verified event once and then as a duplicate returned success both times, retained one invoice record and sent no failure email. This proves controlled retry handling, rather than automatic retry timing.

![Actual six-payment Stripe sandbox checkout](/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-platform/outputs/master-review/stripe-sandbox-installment-checkout.png)

![Welcome delivery result](/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-platform/outputs/master-review/welcome-delivery-log.png)

The existing website uses Resend for automatic messages and Mailchimp for marketing. Kate signed into the existing Resend workspace through GitHub and approved a separate temporary, domain-limited sending key for these tests. After the email tests, that temporary key was revoked and its protected local copy removed. The production sender key was not replaced. The HTML email puts its password button beside the account instructions and does not display the long secure URL.

The agreement attachment has been redesigned as a branded PDF with readable headings, a tuition summary and page numbers. It renders the retained accepted agreement rather than substituting current terms. The exact original document is also embedded for fidelity. All four sample pages were rendered and inspected. A separate sample titled “[TEST PREVIEW] Your Reiki Rising agreement PDF” was sent once to Kate and marked Delivered by Resend. Kate approved the agreement design. This approval does not approve the final enrollment terms or activate checkout.

Kate then requested a shorter, warmer welcome with the technical details elsewhere. The welcome below now celebrates joining, explains the account step and gives the first teaching/live dates. Tuition mechanics stay in the accepted PDF. Attendance, certification, practice logs, session booking and preparation guidance remain in the private portal. A student's actual confirmed enrollment bonus now appears privately from their own stored enrollment record; it is not inferred from the marketing claim. This wording update is saved for review and has not been sent or published.

![Redesigned agreement, first page](/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-platform/output/pdf/previews/enrollment-agreement-1.png)

Both a complimentary group Bridge choice and a separately paid $111 group Bridge order completed automatically. The existing ordinary student’s separate Master purchase then completed without creating another account. The student’s card-update portal also applied a replacement public test card without changing the tuition schedule or making another charge.

The second installment was deliberately declined in Stripe’s sandbox. Its automatic webhook recorded one failure and sent one notice, marked Delivered to the approved test alias. The student’s actual card-update flow applied a good public test card to the customer, subscription and schedule. The same overdue invoice then required one explicitly labeled manual provider retry; its automatic paid event cleared the balance. No duplicate welcome, account or enrollment was created. This does not prove automatic retry timing.

The remaining four provider payments and scheduled ending are now verified. Stripe billed six successful sandbox installments totaling exactly $2,297, with the final $382.85 payment, then automatically ended the schedule without a seventh invoice or payment. For the four later app updates, actual Stripe events were retrieved, verified and manually replayed into the isolated handler using a fresh local signing secret. Those deliveries are manual reconciliation, not another automatic-transport test. Earlier cases separately verified direct automatic delivery. The student's protected portal remained available after the schedule ended. Stripe’s virtual clock does not advance the database’s real seven-day grace period.

![Student portal after the final test payment](/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-platform/outputs/master-review/student-after-final-payment-connected.png)

The “not sure you qualify” path also saved one synthetic question with the requested phone preference and consent, sent its owner notice to Kate and left enrollment/access unchanged. Resend marked that notice Delivered.

The current production domain and GitHub main were independently matched to commit 8231f9f; the candidate is not deployed. Final teaching-sequence verification, applicable financial terms/disclosures, welcome/copy review and live-release approval remain outstanding. A sandbox credential appeared in a tool log during test setup. Kate replaced it through Stripe and completed the protected local setup. The replacement was verified against the same sandbox and retained test records. Production payment credentials were not involved.

The temporary credential form, connected test app and QA driver have been stopped. The original clockless test subscription was canceled without another invoice or payment, preventing future test billing; the alias's fixed plan had already ended automatically. The clean review server on 3017 remains available through the links above. No new email was sent during the final billing checks.

## Optional Bridge Training

Holy Fire® III Bridge Training is optional. It is not a prerequisite for Master Program enrollment or certification. Qualified Reiki Level II practitioners from all Reiki lineages may apply without taking it.

The Bridge offers an introduction to the Holy Fire® III approach and Level I & II Placements before the Master Program. Practitioners trained in another Reiki lineage may choose it to become more familiar with Holy Fire® III and experience these Placements before continuing into Master training.

If you have already received qualifying Holy Fire® III Reiki Level I & II Placements, additional Bridge Training is not needed. Kate can review your training history if you are unsure.

If you choose Bridge Training, complete its educational preparation and Holy Fire® III Reiki Level I & II Placements by January 25, 2027. Students who cannot attend the group training may complete recorded education with approved Placement arrangements.

The alternative method for receiving Level I & II Placements remains pending confirmation of applicable Holy Fire® III teaching guidelines. Access to the educational recording does not confirm an alternative Placement delivery method or complete the Placements.

![Optional Bridge section](/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-platform/outputs/master-review/optional-bridge.jpg)

## Sales page

![Sales page](/Users/magicalbeing/Documents/ChatGPT/Reiki Rising Master Program/work/reiki-master-platform/outputs/master-review/program-page.jpg)

## Tuition

| Option | Early bird through January 10 | Regular from January 11 |
| --- | --- | --- |
| Paid in full | $1,997 | $2,197 |
| 4 monthly payments | $2,297 total: 4 × $574.25 | $2,497 total: 4 × $624.25 |
| 6 monthly payments | $2,297 total: 5 × $382.83 + final $382.85 | $2,497 total: 5 × $416.17 + final $416.15 |
| 8 monthly payments | $2,297 total: 7 × $287.13 + final $287.09 | $2,497 total: 7 × $312.13 + final $312.09 |

Optional Bridge: $111 live group or recorded education with approved Placement arrangements; $222 private by appointment. Private Placement or Ignition make-up: $75 for each 45-minute appointment. Every Master tuition option includes a private 45-minute Personal Integration Session during weeks 12–20. The first three qualifying confirmed enrollments receive the existing bonus based on their recorded Holy Fire Placement history: optional group Bridge Training or an additional private 30-minute session. Self-service history is declared by the student and is not described as verified by Kate. No new bonus conversion or reassignment rule is implied.

## Owner-reviewed application acknowledgment: optional follow-up

**Subject: I’ve received your Reiki Rising application**

Hi Alex,

Thank you for sharing a little of your Reiki path with me. I’ve received your application for the Reiki Rising Usui / Holy Fire® III Reiki Master Teacher Program.

I’ll review your Reiki training and follow up personally about your next steps. If you trained in another Reiki lineage, we can also discuss the optional Holy Fire® III Bridge Training. Taking the Bridge is not a condition of Master enrollment.

Your application begins that conversation. It does not confirm admission, reserve a place or secure a first-three enrollment bonus. No payment has been collected.

You can return to the program details here:
https://bethelightness.com/reiki-master-program

If another question comes up, you’re welcome to reply to this email.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## Owner-reviewed invitation: optional follow-up

**Subject: Your invitation to Reiki Rising**

Hi Alex,

Thank you for sharing your Reiki journey with me. After reviewing your training, I’d love to invite you to take the next step toward joining our founding Master Teacher cohort.

If you would like an introduction to Holy Fire® III before Master training, you may choose the optional Bridge Training. It includes educational preparation and the opportunity to receive Holy Fire® III Level I & II Placements. The live group meets January 19, 2027, from 7–9 PM ET. If you choose it, complete its preparation and Placements by January 25. We’ll confirm arrangements before a separate purchase. You can enroll in the Master Program without taking the Bridge.

Your personal enrollment page brings together the tuition options, participation requirements and full enrollment agreement. Please take time to read them before choosing to enroll.

Review your invitation here:
https://bethelightness.com/reiki-master-program

The cohort is limited to 12 students. An invitation alone does not reserve a place or confirm an enrollment bonus. Your enrollment confirmation will explain what is included once enrollment and payment have been verified.

If you have a question before deciding, reply here and we can talk it through.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## New student welcome with password setup and Master agreement attachment

**Subject: Welcome to Reiki Rising**

Hi Alex,

You’re in! I’m so happy to welcome you to the Reiki Rising Master Teacher Program.

Thank you for saying yes to this next chapter of your Reiki journey. Over these 18 weeks, we’ll deepen our practice, learn from one another and give you space to grow into your own voice as a teacher. I can’t wait to share it with you.

For now, there’s just one thing to do:
https://bethelightness.com/portal-setup

Create your password using the link above, then take a look around your student portal. Use the email address you enrolled with.

We begin January 28, 2027, with your first prerecorded teaching. Our first live gathering is Wednesday, February 3, from 7–8 PM ET. I’ll send the joining details about a week before we meet.

Your portal will be our home for teachings, community updates and the practical details as they become available.

Your enrollment agreement is attached for your records.

For now, take a breath and let yourself celebrate this step. I’m so glad you’re here.

If anything comes up before we begin, you’re always welcome to reply.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## Existing student welcome using their current login

**Subject: Welcome to Reiki Rising**

Hi Alex,

You’re in! I’m so happy to welcome you to the Reiki Rising Master Teacher Program.

Thank you for saying yes to this next chapter of your Reiki journey. Over these 18 weeks, we’ll deepen our practice, learn from one another and give you space to grow into your own voice as a teacher. I can’t wait to share it with you.

For now, there’s just one thing to do:
https://bethelightness.com/account

Sign in with your usual email and password, then take a look around your student portal.

We begin January 28, 2027, with your first prerecorded teaching. Our first live gathering is Wednesday, February 3, from 7–8 PM ET. I’ll send the joining details about a week before we meet.

Your portal will be our home for teachings, community updates and the practical details as they become available.

Your enrollment agreement is attached for your records.

For now, take a breath and let yourself celebrate this step. I’m so glad you’re here.

If anything comes up before we begin, you’re always welcome to reply.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## Voluntarily chosen group Bridge confirmation

**Subject: Your Bridge Training confirmation and preparation**

Hi Alex,

Holy Fire® III Bridge Training is an optional addition for practitioners whose Reiki I & II training was in another lineage. It offers an introduction to Holy Fire® III and the opportunity to receive its Level I & II Placements before Master training. Taking the Bridge is not required for Master enrollment or certification.

Your live group Bridge Training is confirmed. Your separate Bridge payment is $111. This does not replace Master Program enrollment.

The live group training takes place online on Tuesday, January 19, 2027, from 7–9 PM ET. Live registration closes that day at 5 PM ET. The educational recording is available January 20. If you choose this Bridge Training, complete its preparation and Level I & II Placements by January 25.

Your separately purchased Bridge Training and Master Program tuition have independent refund eligibility. Starting services for one purchase does not change the refund eligibility of the other.

A copy of your separate Bridge purchase agreement is included with this message for your records.

Set up your student account here:
https://bethelightness.com/portal-setup

Use the secure link in this email to create your password and open your student account. Your access belongs to the email used for your enrollment.

Reply here if you need to discuss your preparation or attendance.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## Unsuccessful scheduled payment

**Subject: A quick note about your Reiki Rising payment**

Hi Alex,

Your scheduled Reiki Rising tuition payment was unsuccessful. Please review your payment details so we can keep your agreed schedule on track.

Update your payment details here:
https://bethelightness.com/account/reiki-master-payments

You have a seven-calendar-day grace period to resolve the outstanding payment. No late fee will be charged.

If the payment is still unresolved after the grace period, access to course materials, live sessions, Telegram guidance and private sessions may be temporarily suspended. Access will be restored once the overdue payment is resolved or an alternative arrangement has been approved by me.

If you’re experiencing financial hardship, please reply so we can talk about your circumstances. You do not need to navigate it without a conversation.

An agreed payment plan may continue after the program concludes. You do not need to pay the entire tuition balance before receiving your certificate when your training and practice-log requirements have been completed and approved.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## Holy Fire Placement history with confirmed private bonus

**Subject: Welcome to Reiki Rising**

Hi Alex,

You’re in! I’m so happy to welcome you to the Reiki Rising Master Teacher Program.

Thank you for saying yes to this next chapter of your Reiki journey. Over these 18 weeks, we’ll deepen our practice, learn from one another and give you space to grow into your own voice as a teacher. I can’t wait to share it with you.

For now, there’s just one thing to do:
https://bethelightness.com/portal-setup

Create your password using the link above, then take a look around your student portal. Use the email address you enrolled with.

We begin January 28, 2027, with your first prerecorded teaching. Our first live gathering is Wednesday, February 3, from 7–8 PM ET. I’ll send the joining details about a week before we meet.

Your portal will be our home for teachings, community updates and the practical details as they become available.

Your enrollment agreement is attached for your records.

For now, take a breath and let yourself celebrate this step. I’m so glad you’re here.

If anything comes up before we begin, you’re always welcome to reply.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## Voluntarily chosen private Bridge confirmation

**Subject: Your Bridge Training confirmation and preparation**

Hi Alex,

Holy Fire® III Bridge Training is an optional addition for practitioners whose Reiki I & II training was in another lineage. It offers an introduction to Holy Fire® III and the opportunity to receive its Level I & II Placements before Master training. Taking the Bridge is not required for Master enrollment or certification.

Your private Bridge appointment is confirmed. Your separate Bridge payment is $222. This does not replace Master Program enrollment.

Your private appointment follows the arrangements confirmed with me before your purchase. Complete all required preparation and Level I & II Placements by January 25, 2027. Please give at least 24 hours’ notice if you need to cancel or reschedule, with reasonable emergency exceptions at my discretion.

Your separately purchased Bridge Training and Master Program tuition have independent refund eligibility. Starting services for one purchase does not change the refund eligibility of the other.

A copy of your separate Bridge purchase agreement is included with this message for your records.

Set up your student account here:
https://bethelightness.com/portal-setup

Use the secure link in this email to create your password and open your student account. Your access belongs to the email used for your enrollment.

Reply here if you need to discuss your preparation or attendance.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## Recorded Bridge with approved arrangements

**Subject: Your Bridge Training confirmation and preparation**

Hi Alex,

Holy Fire® III Bridge Training is an optional addition for practitioners whose Reiki I & II training was in another lineage. It offers an introduction to Holy Fire® III and the opportunity to receive its Level I & II Placements before Master training. Taking the Bridge is not required for Master enrollment or certification.

Your recorded Bridge education with approved Placement arrangements is confirmed. Your separate Bridge payment is $111. This does not replace Master Program enrollment.

The educational recording is available January 20. Follow the Placement arrangements reviewed with me before your purchase and complete all required preparation and Level I & II Placements by January 25, 2027. The educational recording alone does not complete the Placement requirement.

Your separately purchased Bridge Training and Master Program tuition have independent refund eligibility. Starting services for one purchase does not change the refund eligibility of the other.

A copy of your separate Bridge purchase agreement is included with this message for your records.

Set up your student account here:
https://bethelightness.com/portal-setup

Use the secure link in this email to create your password and open your student account. Your access belongs to the email used for your enrollment.

Reply here if you need to discuss your preparation or attendance.

With love,
Kate
The Lightness of Being
kate@bethelightness.com

## Proposed Master enrollment agreement

Version: 2026-12-03-proposed-5. Awaiting final approval. The checkout hold of up to 31 minutes remains a proposed operational detail.

### Your certificate and enrollment details

All students must upload their Reiki II certificate and provide accurate training details before continuing to tuition and payment. You confirm that the certificate belongs to you and that you have completed Reiki Level II or higher.

Students must have six months of Reiki II practice by January 28, 2027. Kate's Reiki Rising students may use the approved practice-period exception when their email matches an existing qualifying student record. This exception does not waive the certificate requirement: Reiki Rising students must still have and upload their certificates. If your details need clarification or you do not have a certificate, contact Kate before paying.

Your certificate is collected privately for program administration. The upload and training answers are student-provided information; continuing to payment does not mean that Kate has personally reviewed or verified the document. Master Teacher certification remains subject to completion of the program's training and practice requirements and Kate's manual review.

### Refunds and cancellation

Students may request a full refund within 14 calendar days of enrollment in the purchased training, provided they have not begun receiving services for that purchase.

Master Program tuition and separately purchased Bridge Training are handled independently. Beginning services for a separately purchased Bridge Training does not change Master Program refund eligibility. Beginning Master Program services does not change refund eligibility for a separately purchased Bridge Training. Each purchase is evaluated using its own enrollment date and the services received for that purchase.

After the 14-day cancellation period or commencement of the purchased training, tuition is nonrefundable except where otherwise required by applicable law.

Enrollment reserves a space within an intimate, limited-capacity program and represents a commitment to the complete educational experience.

Missed classes, voluntary withdrawal or failure to complete certification requirements do not automatically entitle a student to a refund.

Exceptional circumstances, including serious illness, family emergencies or significant personal hardship, may be reviewed individually by Kate. All cancellation and refund requests must be submitted in writing.

### Optional Bridge Training

Holy Fire® III Bridge Training is optional. Qualified Reiki Level II practitioners from other lineages may enroll in and complete the Master Program without purchasing or attending the Bridge.

The Bridge offers additional Holy Fire® III education and the opportunity to receive Holy Fire® III Reiki Level I & II Placements before Master training. Choosing not to attend does not prevent Master enrollment or certification when the Master Program requirements are met.

If you choose the Bridge, its selected format, tuition, preparation and Placement arrangements are covered by a separate agreement. The January 25 Bridge completion deadline applies only to students who choose that training. Master tuition and Bridge refund eligibility remain independent.

### Your secure checkout reservation

When you open a secure payment page, your displayed tuition and a temporary place are held until the expiration shown on that page, for up to 31 minutes.

A valid payment page opened before an early bird or enrollment deadline may be completed at its displayed tuition until that payment page expires, even if the deadline passes meanwhile. New reservations use the current tuition and cannot begin after enrollment closes.

An application or enrollment invitation does not reserve a place. Opening a payment page does not confirm enrollment or an enrollment bonus. Confirmation follows verified successful payment and the required enrollment review.

### Payment plan commitment

Payment plans are installments toward the full program tuition rather than cancel-anytime memberships.

Students selecting a payment plan agree to complete all scheduled payments, including installments scheduled after the conclusion of the program.

Voluntary withdrawal does not automatically release the student from their remaining financial commitment, subject to applicable law and the agreed enrollment terms.

### Missed payments

If a scheduled payment is unsuccessful, the student will receive an automated notification with instructions to update their payment information. A seven-calendar-day grace period will be provided to resolve the outstanding payment.

If the payment remains unresolved after seven days, access to course materials, live sessions, Telegram guidance and private sessions may be temporarily suspended.

Access will be restored once the overdue payment has been resolved or an alternative payment arrangement has been approved by Kate. No additional late fees will be charged.

Students experiencing financial hardship are encouraged to communicate with Kate before their payment becomes overdue.

### Certification and payment plans

Students are not required to pay their entire tuition balance before receiving their Reiki Master Teacher certificate.

Certification is based on successful completion of all required training, live receipt of the Master Practitioner Placement and four Ignitions and submission and approval of Reiki practice logs.

Students may receive their certificates while continuing their agreed payment schedules.

### Private session cancellation

A minimum of 24 hours' notice is required to cancel or reschedule a private session. This applies to the included 45-minute Personal Integration Session, complimentary enrollment bonus sessions, private Placement or Ignition make-up sessions and private Bridge Training appointments.

Late cancellations or missed appointments may result in forfeiture of the scheduled session, with reasonable exceptions for emergencies at Kate's discretion.

### Program cancellation or rescheduling

If Be The Lightness Inc. cancels the program before commencement, students will receive a full refund.

If an individual class must be rescheduled, an alternative date or appropriate make-up opportunity will be provided.

If the program cannot be completed as promised, an appropriate refund or alternative arrangement will be provided in accordance with applicable law.

## Proposed separate Bridge agreement

Version: 2026-12-02-bridge-proposed-3. Awaiting final approval. The checkout hold of up to 31 minutes remains a proposed operational detail.

### Your Bridge Training

Holy Fire® III Bridge Training is an optional opportunity for Reiki Level II practitioners from other lineages to learn about Holy Fire® III Reiki and receive its Level I & II Placements before the Master Program. It is not a prerequisite for Master Program enrollment or certification.

The live group training is Tuesday, January 19, 2027, from 7–9 PM ET. Live registration closes January 19 at 5 PM ET. The educational recording is available January 20. If you choose Bridge Training, complete the preparation and Level I & II Placements included in that training by January 25.

Private training is by appointment, with the arrangements confirmed by Kate before purchase. Recorded educational training requires separately approved Placement arrangements. An educational recording alone does not complete the Placement requirement.

### Tuition and separate purchases

Founding cohort Bridge tuition is $111 for the live group option, $111 for recorded education with approved Placement arrangements or $222 for private training by appointment. The selected option and exact amount are shown before payment.

Bridge Training is an optional separate purchase from Master Program tuition. You may enroll in and complete the Master Program without taking Bridge Training, subject to the Master Program's own eligibility and certification requirements. Purchasing Bridge Training does not enroll you in the Master Program, reserve a Master place or confirm a founding enrollment bonus.

A secure payment page started before the live group registration deadline keeps its quoted Bridge option and price until the expiry shown on that payment page, for up to 31 minutes. New live group payment reservations close January 19 at 5 PM ET. This short checkout window does not extend the January 25 preparation and Placement deadline.

A confirmed complimentary group Bridge bonus applies only to the group option. It does not cover private training or automatically convert to a recorded option. It does not replace the private 45-minute Personal Integration Session included in the Master Program.

### Refunds and cancellation

You may request a full refund within 14 calendar days of enrollment in the purchased Bridge Training, provided you have not begun receiving services for that purchase. After that period or commencement of the purchased training, the fee is nonrefundable except where otherwise required by applicable law.

Master tuition and separately purchased Bridge Training have independent refund eligibility. Starting one purchase does not change the refund eligibility of the other.

All cancellation and refund requests must be submitted in writing. Exceptional circumstances, including serious illness, family emergencies or significant personal hardship, may be reviewed individually by Kate.

### Private appointment changes

A minimum of 24 hours' notice is required to cancel or reschedule a private Bridge appointment. A late cancellation or missed appointment may result in forfeiture of that scheduled session, with reasonable emergency exceptions at Kate's discretion.

### Provider cancellation or rescheduling

If Be The Lightness Inc. cancels the purchased training before it begins, you will receive a full refund. If a class must be rescheduled, an alternative date or appropriate make-up opportunity will be provided.

If the purchased training cannot be completed as promised, an appropriate refund or alternative arrangement will be provided in accordance with applicable law.
