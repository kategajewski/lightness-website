import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import path from "node:path";

const root = process.cwd();
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { exports: {}, URL, Intl, require(name) {
    if (name.startsWith("@/lib/")) return load(`src/lib/${name.slice(6)}.ts`);
    throw new Error(`Unexpected review dependency ${name}`);
  } };
  vm.runInNewContext(source, context);
  cache.set(file, context.exports);
  return context.exports;
}
const { createReikiMasterMessage } = load("src/lib/reiki-master-messages.ts");
const { reikiMasterEnrollmentTerms: terms } = load("src/lib/reiki-master-enrollment-terms.ts");
const { reikiMasterBridgeAgreement: bridge } = load("src/lib/reiki-master-bridge-agreement.ts");
const { formatReikiMasterMoney: money, splitReikiMasterTuition: split, reikiMasterBridgePolicy: bridgePolicy, reikiMasterTuition: tuition } = load("src/lib/reiki-master-program.ts");
const sample = { name: "Alex", admissionMethod: "certificate_self_enrollment", accountSetup: "new_setup", portalUrl: "https://bethelightness.com/portal-setup", bridgeRequirement: "needs_bridge", bonusKind: "none", totalTuitionCents: 199700, paymentScheduleCents: [199700], agreementVersion: terms.version, agreementText: JSON.stringify(terms), invitationUrl: "https://bethelightness.com/reiki-master-program", paymentUpdateUrl: "https://bethelightness.com/account/reiki-master-payments" };
let output = "# Reiki Rising: design and wording review\n\nPrepared for Kate, updated December 16, 2026. Confirmed schedule: 18 weeks, 17 live classes and one independent exchange week. Week 1 includes the January 28 prep video and February 3 opening class; graduation is June 2. Enrollment path: certificate and training details → tuition and agreement → secure payment. Six months of Reiki II practice is required by January 28, 2027, with an exception for Kate’s Reiki Rising students matched to existing student records. This exception is only for the practice period: every student, including Reiki Rising students, must upload their certificate. Students without a certificate or unsure about eligibility can contact Kate and choose email or phone for her reply. Proposed review copy only. The candidate remains unpublished. The connected tests below use isolated services, synthetic student details and Kate’s selected inbox. No real charge or live student enrollment occurred.\n\n";
output += `## Current pricing and schedule decision

Paid-in-full tuition remains ${money(tuition.earlyBirdPaidInFullCents)} early bird / ${money(tuition.regularPaidInFullCents)} regular. Installment totals are now ${money(tuition.earlyBirdInstallmentTotalCents)} / ${money(tuition.regularInstallmentTotalCents)}, with a ${money(tuition.earlyBirdInstallmentTotalCents - tuition.earlyBirdPaidInFullCents)} installment cost. Kate chose a fixed 4-, 6- or 8-payment schedule with no additional discretionary discount or tuition refund solely for paying earlier. Mandatory early-payment rights and credits remain protected. The separate paper-copy and mailing-address proposal is still pending.

The connected-test record below predates this pricing change. Its older charges and exact test amounts remain historical evidence, not current tuition. No new live payment or email test is implied.

`;
output += "[Interactive nine-step review](http://127.0.0.1:3069/reiki-master-program/review) · [Sales page](http://127.0.0.1:3069/reiki-master-program) · [Application](http://127.0.0.1:3069/reiki-master-program/inquire) · [Full student home](http://127.0.0.1:3069/reiki-master-program/review/student-home)\n\nThese links use the private review server on this computer. [Supporting screens and responses](http://127.0.0.1:3069/reiki-master-program/review/screens) · [Disabled password creation preview](http://127.0.0.1:3069/reiki-master-program/review/password). Stripe controls its hosted payment and card-entry screens. Both the paid-in-full sandbox presentation and an actual six-payment sandbox enrollment have been checked. Account links in the sample wording below are placeholders. New students receive an individual secure password setup link within the welcome email; existing students use their usual login.\n\n";
output += `## Calendar and connected-test update

[Complete class calendar](http://127.0.0.1:3069/reiki-master-program/participation#master-class-calendar-title) · [Master calendar download](http://127.0.0.1:3069/api/calendar/reiki-master-program) · [Separate optional Bridge calendar](http://127.0.0.1:3069/api/calendar/reiki-master-program?training=bridge)

The calendar shows all 18 weeks, the 17 Wednesday gatherings and the April 29–May 5 exchange week. Its download keeps 7–8 PM Eastern across daylight saving time. Bridge Training has a separate optional download. Meeting-provider links will be shared closer to the gatherings.

The isolated test saved a clearly marked synthetic certificate privately and verified its retained bytes. The actual tuition page displayed the correct 4, 6 and 8-payment early bird schedules, each totaling $2,297. The original $1,997 paid-in-full sandbox checkout was reviewed and expired without payment.

A subsequent actual six-payment sandbox checkout succeeded: five payments of $382.83 plus a final $382.85, totaling $2,297. Its schedule is configured to end after the final payment. Stripe labels the installment button “Subscribe”; the checkout also explains the fixed tuition commitment and that the plan does not renew. The automatic completion created one test enrollment, one student account and one Master access grant. One welcome was sent, with the accepted agreement attached, and Resend marked it Delivered to kate@bethelightness.com.

Kate confirmed receiving the original welcome and completed password creation herself. The delivered setup link opened its confirmation page before continuing to Create Password. The authenticated account and protected Master portal were then checked. A separate ordinary student test proved that Bridge access alone does not open the Master portal, while a successful Master payment does. Existing students keep their current login and do not receive an unnecessary password reset.

An initial paid-invoice event arrived before checkout registration and returned the intended retryable error. Replaying that same verified event once and then as a duplicate returned success both times, retained one invoice record and sent no failure email. This proves controlled retry handling, rather than automatic retry timing.

![Actual six-payment Stripe sandbox checkout](${root}/outputs/master-review/stripe-sandbox-installment-checkout.png)

![Welcome delivery result](${root}/outputs/master-review/welcome-delivery-log.png)

The existing website uses Resend for automatic messages and Mailchimp for marketing. Kate signed into the existing Resend workspace through GitHub and approved a separate temporary, domain-limited sending key for these tests. After the email tests, that temporary key was revoked and its protected local copy removed. The production sender key was not replaced. The HTML email puts its password button beside the account instructions and does not display the long secure URL.

The agreement attachment has been redesigned as a branded PDF with readable headings, a tuition summary and page numbers. It renders the retained accepted agreement rather than substituting current terms. The exact original document is also embedded for fidelity. All four sample pages were rendered and inspected. A separate sample titled “[TEST PREVIEW] Your Reiki Rising agreement PDF” was sent once to Kate and marked Delivered by Resend. Kate approved the agreement design. This approval does not approve the final enrollment terms or activate checkout.

Kate then requested a shorter, warmer welcome with the technical details elsewhere. The welcome below now celebrates joining, explains the account step and gives the first teaching/live dates. Tuition mechanics stay in the accepted PDF. Attendance, certification, practice logs, session booking and preparation guidance remain in the private portal. A student's actual confirmed enrollment bonus now appears privately from their own stored enrollment record; it is not inferred from the marketing claim. This wording update is saved for review and has not been sent or published.

![Redesigned agreement, first page](${root}/output/pdf/previews/enrollment-agreement-1.png)

Both a complimentary group Bridge choice and a separately paid $111 group Bridge order completed automatically. The existing ordinary student’s separate Master purchase then completed without creating another account. The student’s card-update portal also applied a replacement public test card without changing the tuition schedule or making another charge.

The second installment was deliberately declined in Stripe’s sandbox. Its automatic webhook recorded one failure and sent one notice, marked Delivered to the approved test alias. The student’s actual card-update flow applied a good public test card to the customer, subscription and schedule. The same overdue invoice then required one explicitly labeled manual provider retry; its automatic paid event cleared the balance. No duplicate welcome, account or enrollment was created. This does not prove automatic retry timing.

The remaining four provider payments and scheduled ending are now verified. Stripe billed six successful sandbox installments totaling exactly $2,297, with the final $382.85 payment, then automatically ended the schedule without a seventh invoice or payment. For the four later app updates, actual Stripe events were retrieved, verified and manually replayed into the isolated handler using a fresh local signing secret. Those deliveries are manual reconciliation, not another automatic-transport test. Earlier cases separately verified direct automatic delivery. The student's protected portal remained available after the schedule ended. Stripe’s virtual clock does not advance the database’s real seven-day grace period.

![Student portal after the final test payment](${root}/outputs/master-review/student-after-final-payment-connected.png)

The “not sure you qualify” path also saved one synthetic question with the requested phone preference and consent, sent its owner notice to Kate and left enrollment/access unchanged. Resend marked that notice Delivered.

The current production domain and GitHub main were independently matched to commit 8231f9f; the candidate is not deployed. Final teaching-sequence verification, applicable financial terms/disclosures, welcome/copy review and live-release approval remain outstanding. A sandbox credential appeared in a tool log during test setup. Kate replaced it through Stripe and completed the protected local setup. The replacement was verified against the same sandbox and retained test records. Production payment credentials were not involved.

The temporary credential form, connected test app and QA driver have been stopped. The original clockless test subscription was canceled without another invoice or payment, preventing future test billing; the alias's fixed plan had already ended automatically. The clean review server on 3017 remains available through the links above. No new email was sent during the final billing checks.

`;
output += "## Optional Bridge Training\n\n" + bridgePolicy.join("\n\n") + `\n\n![Optional Bridge section](${root}/outputs/master-review/optional-bridge.jpg)\n\n`;
output += `## Sales page\n\n![Sales page](${root}/outputs/master-review/program-page.jpg)\n\n`;
output += "## Tuition\n\n| Option | Early bird through January 10 | Regular from January 11 |\n| --- | --- | --- |\n| Paid in full | $1,997 | $2,197 |\n";
for (const count of [4, 6, 8]) {
  const cells = [tuition.earlyBirdInstallmentTotalCents, tuition.regularInstallmentTotalCents].map((total) => {
    const payments = split(total, count);
    return `${money(total)} total: ${payments.at(-1) === payments[0] ? `${count} × ${money(payments[0])}` : `${count - 1} × ${money(payments[0])} + final ${money(payments.at(-1))}`}`;
  });
  output += `| ${count} monthly payments | ${cells.join(" | ")} |\n`;
}
output += "\nOptional Bridge: $111 live group or recorded education with approved Placement arrangements; $222 private by appointment. Private Placement or Ignition make-up: $75 for each 45-minute appointment. Every Master tuition option includes a private 45-minute Personal Integration Session during weeks 12–20. The first three qualifying confirmed enrollments receive the existing bonus based on their recorded Holy Fire Placement history: optional group Bridge Training or an additional private 30-minute session. Self-service history is declared by the student and is not described as verified by Kate. No new bonus conversion or reassignment rule is implied.\n\n";
const messages = [
  ["Owner-reviewed application acknowledgment: optional follow-up", "application_receipt", { ...sample, admissionMethod: "owner_review" }],
  ["Owner-reviewed invitation: optional follow-up", "invitation", { ...sample, admissionMethod: "owner_review" }],
  ["New student welcome with password setup and Master agreement attachment", "welcome", sample],
  ["Existing student welcome using their current login", "welcome", { ...sample, accountSetup: "existing_login", portalUrl: "https://bethelightness.com/account" }],
  ["Voluntarily chosen group Bridge confirmation", "bridge", { ...sample, bridgeOption: "group", amountCents: 11100, agreementVersion: bridge.version, agreementText: JSON.stringify(bridge) }],
  ["Unsuccessful scheduled payment", "payment_failed", sample],
  ["Holy Fire Placement history with confirmed private bonus", "welcome", { ...sample, bridgeRequirement: "already_qualified", bonusKind: "private_30_minutes" }],
  ["Voluntarily chosen private Bridge confirmation", "bridge", { ...sample, bridgeOption: "private", amountCents: 22200, agreementVersion: bridge.version, agreementText: JSON.stringify(bridge) }],
  ["Recorded Bridge with approved arrangements", "bridge", { ...sample, bridgeOption: "recorded", amountCents: 11100, agreementVersion: bridge.version, agreementText: JSON.stringify(bridge) }],
];
for (const [title, kind, input] of messages) {
  const message = createReikiMasterMessage(kind, input);
  output += `## ${title}\n\n**Subject: ${message.subject}**\n\n${message.text}\n\n`;
}
for (const [title, agreement] of [["Proposed Master enrollment agreement", terms], ["Proposed separate Bridge agreement", bridge]]) {
  output += `## ${title}\n\nVersion: ${agreement.version}. Awaiting final approval. The checkout hold of up to 31 minutes remains a proposed operational detail.\n\n`;
  for (const section of agreement.sections) output += `### ${section.title}\n\n${section.paragraphs.join("\n\n")}\n\n`;
}
const file = path.join(root, "outputs/master-review/Review guide.md");
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, output.trimEnd() + "\n");
console.log("Updated exact review wording and agreements in outputs/master-review/Review guide.md");
