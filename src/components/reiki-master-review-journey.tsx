"use client";

import { ReikiMasterCertificateForm } from "@/components/reiki-master-certificate-form";
import { ReikiMasterQuestionForm } from "@/components/reiki-master-question-form";
import { ReikiMasterPaymentCard } from "@/components/reiki-master-payment-card";
import { ReikiMasterBridgePurchaseForm } from "@/components/reiki-master-bridge-purchase-form";

import { useState } from "react";
import { ReikiMasterEnrollmentStatusPanel, reikiMasterEnrollmentStatusCopy } from "@/components/reiki-master-enrollment-status-panel";
import { ReikiMasterEnrollmentForm } from "@/components/reiki-master-enrollment-form";
import Link from "next/link";
import { createReikiMasterMessage, reikiMasterMessageKinds, type ReikiMasterMessageKind } from "@/lib/reiki-master-messages";
import { reikiMasterEnrollmentTerms } from "@/lib/reiki-master-enrollment-terms";
import { reikiMasterTuition, splitReikiMasterTuition } from "@/lib/reiki-master-program";
import { renderReikiMasterEmailHtml } from "@/lib/reiki-master-email-template";
import { reikiMasterBridgeAgreement, reikiMasterBridgeAgreementText } from "@/lib/reiki-master-bridge-agreement";
import type { ReikiMasterBridgeOption } from "@/lib/reiki-master-bridge";
import styles from "./reiki-master-review.module.css";

const stages = [
  ["application", "01", "Certificate and training"],
  ["enrollment", "02", "Tuition and agreement"],
  ["confirmation", "03", "Payment states"],
  ["account", "04", "Account and welcome"],
  ["portal", "05", "Student home"],
  ["bridge", "06", "Optional Bridge"],
  ["questions", "07", "Contact Kate"],
  ["care", "08", "Ongoing support"],
  ["messages", "09", "All email wording"],
] as const;

type Stage = typeof stages[number][0];
type Payment = "full" | "4" | "6" | "8";
type Preparation = "needs_bridge" | "group_bonus" | "already_qualified" | "private_bonus";
const emailTitles: Record<ReikiMasterMessageKind, string> = {
  application_receipt: "Application receipt: owner-reviewed follow-up",
  invitation: "Personal invitation: owner-reviewed follow-up",
  welcome: "Welcome and preparation",
  agreement_copy: "Agreement copy: reference preview only",
  bridge: "Bridge preparation",
  payment_failed: "Unsuccessful scheduled payment",
  payment_confirmed: "Payment confirmation: reference preview only",
};

const agreementCopy = reikiMasterEnrollmentTerms.sections.map((section) => `${section.title}\n${section.paragraphs.join("\n\n")}`).join("\n\n");

function ReviewEmail({ kind, data }: { kind: ReikiMasterMessageKind; data: Parameters<typeof createReikiMasterMessage>[1] }) {
  const ownerFollowUp = kind === "application_receipt" || kind === "invitation";
  const referenceOnly = kind === "agreement_copy" || kind === "payment_confirmed";
  const message = createReikiMasterMessage(kind, ownerFollowUp ? { ...data, admissionMethod: "owner_review" } : data);
  return (
    <div className={styles.emailReview}>
      <p className={styles.kicker}>{referenceOnly ? "Reference preview only" : "Proposed email"}</p>
      {referenceOnly && <p className={styles.reviewOnly}>This wording is for reference. It is not sent as a separate email in the enrollment flow.</p>}
      <p className={styles.emailSubject}><span>Subject</span>{message.subject}</p>
      <p className={styles.recipient}>To: Alex &lt;alex@example.test&gt; · Preview only</p>
      {["welcome", "bridge"].includes(kind) && <p className={styles.reviewOnly}>Links are placeholders in this preview. New students receive their own secure password setup link in the welcome email.</p>}
      <iframe title={`Email preview: ${emailTitles[kind]}`} srcDoc={renderReikiMasterEmailHtml(message, ["welcome", "bridge"].includes(kind) ? { portalUrl: data?.portalUrl || "https://bethelightness.com/account", actionLabel: data?.accountSetup === "new_setup" ? "Create my password" : "Open my student account" } : kind === "invitation" ? { actionUrl: "https://bethelightness.com/reiki-master-program", actionLabel: "Review My Invitation" } : kind === "application_receipt" ? { actionUrl: "https://bethelightness.com/reiki-master-program", actionLabel: "Return to the Program" } : kind === "payment_failed" ? { actionUrl: "https://bethelightness.com/account/reiki-master-payments", actionLabel: "Update My Payment Details" } : {})} sandbox="" className={styles.emailFrame} />
      <details className={styles.details}>
        <summary>Read the complete email text</summary>
        <div className={styles.emailText}>{message.text}</div>
      </details>
    </div>
  );
}

export function ReikiMasterJourneyReview() {
  const [stage, setStage] = useState<Stage>("application");
  const [payment, setPayment] = useState<Payment>("full");
  const [phase, setPhase] = useState<"early_bird" | "regular">("early_bird");
  const [preparation, setPreparation] = useState<Preparation>("needs_bridge");
  const [accountSetup, setAccountSetup] = useState<"new_setup" | "existing_login">("new_setup");
  const [emailKind, setEmailKind] = useState<ReikiMasterMessageKind>("welcome");
  const [bridgeOption, setBridgeOption] = useState<ReikiMasterBridgeOption>("group");
  const early = phase === "early_bird";
  const installmentTotal = early ? reikiMasterTuition.earlyBirdInstallmentTotalCents : reikiMasterTuition.regularInstallmentTotalCents;
  const total = payment === "full" ? early ? reikiMasterTuition.earlyBirdPaidInFullCents : reikiMasterTuition.regularPaidInFullCents : installmentTotal;
  const schedule = payment === "full" ? [total] : splitReikiMasterTuition(installmentTotal, Number(payment));
  const showBridgeOption = preparation === "needs_bridge" || preparation === "group_bonus";
  const bonusKind = preparation === "group_bonus" ? "group_bridge" : preparation === "private_bonus" ? "private_30_minutes" : "none";
  const messageData = {
    name: "Alex",
    admissionMethod: "certificate_self_enrollment" as const,
    accountSetup,
    portalUrl: `https://bethelightness.com/${accountSetup === "new_setup" ? "portal-setup" : "account"}`,
    bridgeRequirement: showBridgeOption ? "needs_bridge" as const : "already_qualified" as const,
    bonusKind: bonusKind as "none" | "group_bridge" | "private_30_minutes",
    paymentOption: payment === "full" ? "full" : `plan-${payment}`,
    totalTuitionCents: total,
    paymentScheduleCents: schedule,
    agreementVersion: reikiMasterEnrollmentTerms.version,
    agreementText: agreementCopy,
    // No fabricated acceptance timestamp is added to a review-only agreement.
  };
  const currentIndex = stages.findIndex(([key]) => key === stage);
  const bridgeAmountCents = bridgeOption === "private" ? reikiMasterTuition.bridgePrivateCents : bridgeOption === "recorded" ? reikiMasterTuition.bridgeRecordedEducationCents : bonusKind === "group_bridge" ? 0 : reikiMasterTuition.bridgeGroupCents;
  const bridgeMessageData = { ...messageData, bridgeOption: showBridgeOption ? bridgeOption : undefined, amountCents: showBridgeOption ? bridgeAmountCents : undefined, agreementVersion: showBridgeOption ? reikiMasterBridgeAgreement.version : undefined, agreementText: showBridgeOption ? reikiMasterBridgeAgreementText(bridgeOption, bridgeAmountCents) : undefined };
  const relevantEmail: Partial<Record<Stage, ReikiMasterMessageKind>> = { bridge: "bridge", account: "welcome", care: "payment_failed" };

  return (
    <div className={styles.review}>
      <div className={styles.reviewLinks}>
        <Link href="/reiki-master-program" className="button-pill button-pill-secondary">Open sales page</Link>
        <Link href="/reiki-master-program/inquire" className="button-pill button-pill-secondary">Open certificate enrollment</Link>
        <Link href="/reiki-master-program/review/screens" className="button-pill button-pill-secondary">More screens and responses</Link>
        <p>Choose a step below to review the screens and exact message wording.</p>
      </div>

      <div className={styles.layout}>
        <nav aria-label="Student journey review steps" className={styles.navigation}>
          {stages.map(([key, number, title]) => <button key={key} type="button" aria-current={stage === key ? "step" : undefined} onClick={() => setStage(key)}><span>{number}</span>{title}</button>)}
        </nav>

        <div className={styles.workspace}>
          <div className={styles.previewControls}>
            <label>Tuition period for preview<select value={phase} onChange={(event) => setPhase(event.target.value as typeof phase)}><option value="early_bird">Early bird</option><option value="regular">Regular</option></select></label>
            <label>Student preparation for preview<select value={preparation} onChange={(event) => setPreparation(event.target.value as Preparation)}><option value="needs_bridge">Other Reiki lineage · Bridge optional</option><option value="group_bonus">Other lineage + optional group Bridge bonus</option><option value="already_qualified">Holy Fire Level I & II Placements already received</option><option value="private_bonus">Holy Fire Placements + confirmed private bonus</option></select></label>
            <label>Student account for preview<select value={accountSetup} onChange={(event) => setAccountSetup(event.target.value as typeof accountSetup)}><option value="new_setup">New student · create a password</option><option value="existing_login">Existing student · usual login</option></select></label>
          </div>

          <p className={styles.stepAnnouncement} aria-live="polite">Step {currentIndex + 1} of {stages.length}: {stages[currentIndex][2]}</p>

          <section className={styles.screen} aria-label={`${stages[currentIndex][2]} preview`}>
            <div className={styles.brand}>The Lightness of Being<span>REIKI RISING</span></div>

            {stage === "application" && <>
              <p className={styles.kicker}>Your first step</p><h2>Your training, then your tuition.</h2>
              <p>The enrollment path requires a Reiki II certificate and a few training details before students can continue to tuition and the agreement. Six months of Reiki II practice by January 28 is required, with a practice-period exception matched to Kate’s existing Reiki Rising student records. Reiki Rising students must still upload their certificates.</p>
              <ReikiMasterCertificateForm applicationRequestId="00000000-0000-4000-8000-000000000000" preview />
              <button type="button" className="button-pill mt-6" onClick={() => setStage("enrollment")}>Preview the next step: tuition and agreement</button>
              <p className={styles.reviewOnly}>This review navigation does not submit a certificate or establish eligibility. The real enrollment path checks its required file and training details before opening the next step.</p>
            </>}

            {stage === "enrollment" && <>
              <p className={styles.kicker}>Founding Cohort Tuition · 2027</p><h2>Choose the rhythm that supports you.</h2>
              <p className={styles.reviewOnly}>This is the same enrollment form students reach after submitting their certificate and training details, shown in preview mode. Agreement acceptance and payment are disabled.</p>
              <div className={styles.actualEnrollment} onChangeCapture={(event) => {
                const target = event.target;
                if (target instanceof HTMLInputElement && target.name === "paymentOption") {
                  setPayment(target.value === "full" ? "full" : target.value.slice(5) as Payment);
                }
              }}>
                <ReikiMasterEnrollmentForm invitationToken={"A".repeat(43)} email="alex@example.test" name="Alex" bridgeRequirement={showBridgeOption ? "needs_bridge" : "already_qualified"} admissionMethod="certificate_self_enrollment" phase={phase} requestId="preview-request-only" preview />
              </div>
            </>}

            {stage === "bridge" && <>
              <p className={styles.kicker}>An optional addition</p><h2>{showBridgeOption ? "A bridge into Holy Fire® III, if you choose." : "Your foundation is already in place."}</h2>
              {showBridgeOption ? <><p>This optional training is designed for practitioners whose Reiki I & II training was in another lineage. Learn about Holy Fire® III and receive its Level I & II Placements before Master training if that feels supportive. You may enroll in and complete the Master Program without taking the Bridge.</p><div className={styles.optionGrid}><article><h3>Live group</h3><p className={styles.amount}>{bonusKind === "group_bridge" ? "Included bonus" : "$111"}</p><p>January 19, 2027<br />7–9 PM ET · Online</p><p>Live registration closes January 19 at 5 PM ET.</p></article><article><h3>Private by appointment</h3><p className={styles.amount}>$222</p><p>Scheduled with Kate, subject to availability.</p><p>The complimentary group bonus does not cover private training.</p></article></div><details className={styles.details}><summary>What if I cannot attend the group training?</summary><p>The educational recording is available January 20 at the $111 founding rate with approved Placement arrangements. Alternative Placement delivery remains pending teaching-guideline confirmation. An educational recording does not replace the required Placements.</p></details><p className={styles.softPanel}>If you choose the Bridge, complete its preparation and Level I & II Placements by January 25. This date applies to the optional Bridge purchase and does not add a Master enrollment prerequisite.</p></> : <><p>You indicated that you have already received Holy Fire® III Reiki Level I & II Placements. Additional Bridge Training is not needed for the Master Program. The Bridge remains optional for practitioners from other lineages as well.</p>{bonusKind === "private_30_minutes" && <div className={styles.softPanel}><h3>Your confirmed founding bonus</h3><p>An additional private 30-minute Reiki or coaching session with Kate, separate from your included 45-minute Personal Integration Session.</p></div>}<p>Your next step is to prepare for the first Master module on January 28.</p></>}
              <p className={styles.finePrint}>Master tuition and separately purchased Bridge Training have independent refund eligibility. Beginning one purchase does not change the other’s refund eligibility.</p>
              {showBridgeOption && <details className={styles.details}><summary>Preview the actual Bridge purchase form and separate agreement</summary><div className="mt-6"><ReikiMasterBridgePurchaseForm headingLevel={3} selectedOption={bridgeOption} onOptionChange={setBridgeOption} preview options={[{ key: "group", amountCents: bonusKind === "group_bridge" ? 0 : reikiMasterTuition.bridgeGroupCents, complimentaryGroup: bonusKind === "group_bridge" }, { key: "private", amountCents: reikiMasterTuition.bridgePrivateCents, complimentaryGroup: false }, { key: "recorded", amountCents: reikiMasterTuition.bridgeRecordedEducationCents, complimentaryGroup: false }]} /></div></details>}
            </>}

            {stage === "confirmation" && <>
              <p className={styles.kicker}>The actual checkout return page</p>
              <h2>{reikiMasterEnrollmentStatusCopy.title}</h2>
              <p>{reikiMasterEnrollmentStatusCopy.description}</p>
              <ReikiMasterEnrollmentStatusPanel />
              <p className={styles.reviewOnly}>This is the same panel used after checkout. It waits for verified confirmation by email. Stripe presents payment details on its own secure page; that screen has not yet been reviewed in the configured sandbox.</p>
              <div className={styles.stepActions}><Link className="button-pill button-pill-secondary" href="/reiki-master-program/payment-help?issue=quote_changed">Preview changed tuition help</Link><Link className="button-pill button-pill-secondary" href="/reiki-master-program/payment-help?issue=payment_unavailable">Preview payment help</Link></div>
            </>}

            {stage === "account" && <>
              <p className={styles.reviewOnly}>Account setup walkthrough. The existing sign-in and secure password setup pages are reused.</p><p className={styles.kicker}>Your student account</p><h2>A place to return to.</h2><p>Your Master Program access is connected to the email used for enrollment.</p>
              <div className={styles.optionGrid}><article><h3>New to the student portal?</h3><p>Follow the secure account setup instructions in your welcome message. Use the email associated with your enrollment.</p><button type="button" className="button-pill button-pill-secondary" disabled>Preview: account setup</button></article><article><h3>Already have an account?</h3><p>Use your existing login. Your Master Program will appear alongside the courses you already have access to.</p><button type="button" className="button-pill button-pill-secondary" disabled>Preview: sign in</button></article></div>
              <Link className="button-pill button-pill-secondary" href="/login">Open the actual sign-in page</Link><p>If you cannot find your setup message or have trouble signing in, contact Kate before creating another account.</p><button type="button" className="button-pill" onClick={() => setStage("portal")}>Preview your student home</button>
            </>}

            {stage === "portal" && <>
              <p className={styles.kicker}>Condensed illustration · Student home</p><h2>Begin where you are.</h2><p>Your home for the teachings, practice and support that make this journey your own.</p>
              <div className={styles.portalRows}>{[
                ["Your teachings", "First module opens January 28", "Prerecorded teachings release on Thursdays. Your released lessons and resources will appear here."],
                ["Live gatherings", "First gathering: February 3, 7–8 PM ET", "17 one-hour live sessions and one independent Reiki exchange week. Joining details will be emailed about a week before the first live gathering and posted here. Eligible replays will also be shared here."],
                ["Telegram community", "Your cohort invitation", "Join through the invitation provided for this group. Active guidance runs throughout the 18-week program."],
                ["Personal Integration Session", "One private 45-minute session", "Available during weeks 12–20, including time after the course. Booking instructions will appear here when appointments open."],
                ["Practice logs and certification", "Complete, submit and receive Kate’s review", "Follow the published practice requirements. Outstanding logs may be submitted by December 2, 2027, with extensions at Kate’s discretion."],
              ].map(([title, subtitle, body]) => <article key={title}><div><h3>{title}</h3><p>{body}</p></div><span>{subtitle}</span></article>)}</div>
              <p className={styles.finePrint}>This condensed illustration introduces the student home. Open the actual home below to review its complete wording, practice requirements and course outline. No live links, invitations or lesson media are released by this screen.</p>
              <Link href="/reiki-master-program/review/student-home" className="button-pill">Open the actual student home preview</Link>
            </>}

            {stage === "questions" && <>
              <p className={styles.kicker}>A separate conversation</p><h2>Not sure you qualify?</h2><p>Students without a certificate or with questions about eligibility can contact Kate before paying. They can choose email or phone for their preferred reply.</p>
              <ReikiMasterQuestionForm preview />
              <Link href="/reiki-master-program/questions" className="button-pill button-pill-secondary mt-6">Open the actual questions page</Link>
            </>}

            {stage === "care" && <>
              <p className={styles.kicker}>Care and clear expectations</p><h2>Space for a conversation.</h2><div className={styles.softPanel}><h3>If a scheduled payment is unsuccessful</h3><p>The proposed policy provides a seven-calendar-day grace period with no late fee. If a payment remains unresolved, access may be temporarily suspended until it is resolved or Kate approves another arrangement.</p><p>Students experiencing hardship are encouraged to contact Kate before their payment becomes overdue.</p></div><div className={styles.softPanel}><h3>If a private appointment needs to change</h3><p>Give at least 24 hours’ notice to cancel or reschedule. This applies to included, bonus, make-up and private Bridge sessions. Late cancellation or a missed appointment may forfeit that scheduled session, with reasonable emergency exceptions at Kate’s discretion.</p></div><p className={styles.reviewOnly}>These are proposed policies for review. The preview does not send reminders, suspend access or enforce a cancellation.</p>
              <div className="mt-8"><p className={styles.kicker}>Payment card · Before opening Stripe</p><ReikiMasterPaymentCard headingLevel={3} preview /></div>
              <div className="mt-8"><p className={styles.kicker}>Payment card · After returning from Stripe</p><ReikiMasterPaymentCard headingLevel={3} stage="apply" preview /></div>
            </>}

            {stage === "messages" && <>
              <p className={styles.kicker}>Words for each part of the journey</p><h2>Every message, in full.</h2><p>The standard enrollment path sends a welcome email with the retained agreement after verified payment. The optional Bridge has its own confirmation, and payment plans have a failed-payment notice. Application receipts and personal invitations are available only for a separate owner-reviewed follow-up; they are not a waiting step in the certificate enrollment path. Preparation, tuition and confirmed-bonus examples follow the preview selections above.</p><label className={styles.stateLabel}>Email to review<select value={emailKind} onChange={(event) => setEmailKind(event.target.value as ReikiMasterMessageKind)}>{reikiMasterMessageKinds.filter((kind) => kind !== "agreement_copy" && kind !== "payment_confirmed").map((kind) => <option key={kind} value={kind}>{emailTitles[kind]}</option>)}</select></label><ReviewEmail kind={emailKind} data={emailKind === "bridge" ? bridgeMessageData : messageData} />
            </>}
          </section>

          {stage !== "messages" && relevantEmail[stage] && <ReviewEmail kind={relevantEmail[stage]!} data={relevantEmail[stage] === "bridge" ? bridgeMessageData : messageData} />}
          {stage === "enrollment" && <details className={styles.details}><summary>Preview the enrollment agreement attachment</summary><p className={styles.reviewOnly}>This copy accompanies the welcome email after purchase. The actual attachment also includes the accepted name, time, selected tuition and exact schedule.</p><div className={styles.emailText}>{agreementCopy}</div></details>}
          <div className={styles.stepActions}>
            <button type="button" className="button-pill button-pill-secondary" disabled={currentIndex === 0} onClick={() => setStage(stages[currentIndex - 1][0])}>Previous step</button>
            <button type="button" className="button-pill" disabled={currentIndex === stages.length - 1} onClick={() => setStage(stages[currentIndex + 1][0])}>Next step</button>
          </div>
        </div>
      </div>
    </div>
  );
}
