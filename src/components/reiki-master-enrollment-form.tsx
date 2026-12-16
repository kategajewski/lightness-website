"use client";

import { useState, type ReactNode } from "react";
import { FormSecurityFields } from "@/components/form-security-fields";
import { reikiMasterEnrollmentTerms } from "@/lib/reiki-master-enrollment-terms";
import { quoteReikiMasterTuitionForPhase, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";
import { formatReikiMasterMoney } from "@/lib/reiki-master-program";
import type { ReikiMasterAdmissionMethod } from "@/lib/reiki-master-admission";

type Props = {
  invitationToken: string;
  email: string;
  name?: string;
  admissionMethod?: ReikiMasterAdmissionMethod;
  bridgeRequirement: "needs_bridge" | "already_qualified";
  phase: "early_bird" | "regular";
  requestId: string;
  enabled?: boolean;
  installmentsAvailable?: boolean;
  preview?: boolean;
  securityWidget?: ReactNode;
};

export function ReikiMasterEnrollmentForm({ invitationToken, email, name, admissionMethod = "owner_review", bridgeRequirement, phase, requestId, enabled = false, installmentsAvailable = false, preview = false, securityWidget }: Props) {
  const [option, setOption] = useState<ReikiMasterPaymentOption>("full");
  const showInstallments = preview || installmentsAvailable;
  const selectedOption = showInstallments ? option : "full";
  const quote = quoteReikiMasterTuitionForPhase(selectedOption, phase);
  const optionKeys: readonly ReikiMasterPaymentOption[] = showInstallments ? ["full", "plan-4", "plan-6", "plan-8"] : ["full"];
  const acknowledgments = [
    ["tuition", `I understand the full tuition is ${formatReikiMasterMoney(quote.totalCents)} for my selected option.`],
    ["payment_schedule", quote.installmentCount === 1 ? "I have selected payment in full." : `I agree to the complete ${quote.installmentCount}-payment tuition schedule, including payments after the program if applicable. This is a fixed tuition commitment.`],
    ["refunds", "I have read the refund and cancellation terms. Master tuition and any separately purchased Bridge Training are handled independently."],
    ["missed_payments", "I have read the missed-payment, grace-period and access policies."],
    ["attendance_certification", "I understand the live Placement and Ignition requirements, practice logs and Kate's manual certification review."],
    ["bridge_requirements", "I understand Bridge Training is optional. I may enroll in and complete the Master Program without purchasing or attending it, provided I meet the Master Program requirements. Any Bridge purchase has its own agreement."],
  ];
  return (
    <form action={preview || !enabled ? undefined : "/api/reiki-master/checkout"} method="post" onSubmit={preview || !enabled ? (event) => event.preventDefault() : undefined} className="space-y-7">
      <input type="hidden" name="invitationToken" value={invitationToken} />
      <input type="hidden" name="agreementVersion" value={reikiMasterEnrollmentTerms.version} />
      <input type="hidden" name="quotedPricePhase" value={phase} />
      <input type="hidden" name="quotedTotalCents" value={quote.totalCents} />
      <input type="hidden" name="requestId" value={requestId} />
      <FormSecurityFields />
      <div className="rounded-[24px] bg-[var(--color-rose-soft)] p-6">
        <p className="text-sm font-bold font-brand uppercase tracking-widest">{admissionMethod === "certificate_self_enrollment" ? "Your next enrollment step" : "Your personal invitation"}</p>
        <p className="mt-3 leading-relaxed">{admissionMethod === "certificate_self_enrollment" ? `${name ? `${name}, your` : "Your"} certificate upload and training answers have been saved. Based on the training details you provided, you can continue with the tuition option and agreement below using ${email}. Uploading a certificate does not mean it has been verified by Kate.` : `${name ? `${name}, your` : "Your"} training has been reviewed by Kate. This invitation is for ${email}.`}</p>
        <p className="mt-3 text-sm leading-relaxed">{admissionMethod === "certificate_self_enrollment" ? "Saving your details does not reserve a place or confirm a founding enrollment bonus." : "An invitation does not reserve a place or confirm a founding enrollment bonus."} Your place and any bonus are confirmed after enrollment and payment have been verified.</p>
      </div>
      <fieldset>
        <legend className="display-card-title">Choose your tuition option.</legend>
        <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">{phase === "early_bird" ? "Early bird" : "Regular"} Founding Cohort Tuition. Every option includes the complete program.</p>
        {preview && <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">Review only. Proposed monthly payment options are shown for Kate’s review. This preview does not enable them in checkout.</p>}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {optionKeys.map((key) => {
            const item = quoteReikiMasterTuitionForPhase(key, phase);
            return <label key={key} className={`flex cursor-pointer items-start gap-3 rounded-[20px] border p-5 ${selectedOption === key ? "border-[var(--color-text)] bg-[var(--color-rose-soft)]" : "border-[var(--color-line)] bg-[var(--color-surface)]"}`}><input type="radio" name="paymentOption" value={key} checked={selectedOption === key} onChange={() => setOption(key)} className="mt-1" /><span><strong className="block">{key === "full" ? "Paid in full" : `${item.installmentCount} monthly payments`}</strong><span className="mt-2 block">{formatReikiMasterMoney(item.initialPaymentCents)}{key !== "full" && " first payment"}</span><span className="mt-2 block text-sm">{formatReikiMasterMoney(item.totalCents)} total tuition</span></span></label>;
          })}
        </div>
      </fieldset>
      <section aria-labelledby="selected-schedule" className="rounded-[24px] border border-[var(--color-line)] p-6">
        <h2 id="selected-schedule" className="display-card-title">Your selected payment schedule.</h2>
        <p className="mt-3 text-sm leading-relaxed">{quote.installmentCount === 1 ? "The full tuition is due at enrollment." : "The first payment is due at enrollment. Further installments are monthly. The plan ends after the final scheduled payment."}</p>
        <ol className="mt-5 divide-y divide-[var(--color-line)]">{quote.paymentsCents.map((amount, index) => <li key={index} className="flex justify-between gap-4 py-3 text-sm"><span>{index === 0 ? "At enrollment" : `Monthly installment ${index + 1}`}</span><strong>{formatReikiMasterMoney(amount)}</strong></li>)}</ol>
        <p className="mt-4 font-bold">Total tuition: {formatReikiMasterMoney(quote.totalCents)}</p>
      </section>
      <section className="rounded-[24px] border border-[var(--color-line)] p-6" aria-labelledby="your-bridge-preparation">
        <h2 id="your-bridge-preparation" className="display-card-title">Optional Bridge Training.</h2>
        <p className="mt-3 leading-relaxed">{bridgeRequirement === "already_qualified" ? "You have already received Holy Fire III Level I & II Placements. Additional Bridge Training is not needed for the Master Program." : "If your Reiki I & II training was in another lineage, you may choose this optional introduction to Holy Fire III and the opportunity to receive its Level I & II Placements before Master training. You may enroll without taking the Bridge. Group training is $111 or private training by appointment is $222, purchased separately if you choose it. Any confirmed complimentary group Bridge bonus is also optional to use."}</p>
      </section>
      <section aria-labelledby="enrollment-agreement" className="rounded-[24px] border border-[var(--color-line)] p-6">
        <h2 id="enrollment-agreement" className="display-card-title">Read your enrollment agreement.</h2>
        {!enabled && <p className="mt-3 rounded-2xl bg-[var(--color-rose-soft)] p-4 text-sm leading-relaxed">Proposed wording for review. No agreement is accepted and no payment is collected in this preview.</p>}
        <p className="mt-4 text-sm">Version: {reikiMasterEnrollmentTerms.version}. Keep a copy of this page for your records.</p>
        {reikiMasterEnrollmentTerms.sections.map((section) => <details key={section.title} className="mt-4 border-t border-[var(--color-line)] pt-4"><summary className="cursor-pointer py-2 font-bold">{section.title}</summary>{section.paragraphs.map((paragraph) => <p key={paragraph} className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">{paragraph}</p>)}</details>)}
      </section>
      <fieldset>
        <legend className="display-card-title">Please review and acknowledge.</legend>
        <div className="mt-5 space-y-4">{acknowledgments.map(([key, label]) => <label key={key} className="flex items-start gap-3 text-sm leading-relaxed"><input key={`${key}-${selectedOption}`} type="checkbox" name={`acknowledgment_${key}`} value="yes" required className="mt-1" /><span>{label}</span></label>)}</div>
      </fieldset>
      <label className="block text-sm font-bold">Your full name<input className="mt-2 block w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3 font-normal" name="agreementFullName" autoComplete="name" minLength={2} maxLength={160} required /></label>
      {securityWidget}
      <button className="button-pill disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={!enabled || preview}>{preview || !enabled ? "Preview only · payment is inactive" : "Continue to secure payment"}</button>
      <p className="text-sm leading-relaxed text-[var(--color-muted)]">Questions before deciding? Contact kate@bethelightness.com. You will receive a copy of your accepted agreement with your enrollment confirmation.</p>
    </form>
  );
}
