"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { submitReikiMasterInterest } from "@/app/reiki-master-program/inquire/actions";
import { FormSecurityFields } from "@/components/form-security-fields";
import { initialReikiMasterInterestState, isReikiMasterPlacementStatus, reikiMasterPlacementOptions, type ReikiMasterInterestValues } from "@/lib/reiki-master-interest";

const fieldClass = "min-h-12 w-full min-w-0 rounded-[16px] border border-[var(--color-line)] bg-[var(--color-cream)] px-4 py-3 text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-forest)]";

export function ReikiMasterInterestForm({ securityWidget }: { securityWidget: ReactNode }) {
  const [state, action, pending] = useActionState(submitReikiMasterInterest, initialReikiMasterInterestState);
  const savedHeading = useRef<HTMLHeadingElement>(null);
  // Controlled fields preserve the student's answers when a server check fails.
  const [values, setValues] = useState<ReikiMasterInterestValues>({
    name: "", email: "", reikiTraining: "", holyFirePlacements: "", questions: "", contactConsent: false,
  });
  useEffect(() => {
    if (state.status === "saved") {
      savedHeading.current?.focus();
      return;
    }
    if (state.status !== "error") return;
    // Siteverify tokens are single use. Refresh the page's widget for a retry.
    const turnstile = (window as Window & { turnstile?: { reset: () => void } }).turnstile;
    if (turnstile) turnstile.reset();
  }, [state]);
  const update = <K extends keyof ReikiMasterInterestValues>(key: K, value: ReikiMasterInterestValues[K]) => {
    setValues((previous) => ({ ...previous, [key]: value }));
  };
  const error = (field: keyof ReikiMasterInterestValues) => state.errors[field] ? (
    <p id={`${field}-error`} className="mt-2 text-sm text-[#763c32]">{state.errors[field]}</p>
  ) : null;

  if (state.status === "saved") {
    return (
      <section aria-labelledby="interest-saved-heading" className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-cream)] p-6 sm:p-10">
        <p className="text-[0.72rem] font-bold font-brand uppercase tracking-[0.18em] text-[var(--color-muted)]">Application received for review</p>
        <h2 ref={savedHeading} id="interest-saved-heading" tabIndex={-1} aria-describedby="interest-saved-message" className="display-section-title mt-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-forest)]">Thank you for reaching out.</h2>
        <p id="interest-saved-message" role="status" aria-live="polite" className="mt-5 leading-relaxed text-[var(--color-muted)]">{state.message}</p>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">This application does not enroll you in the program, reserve a place, confirm an enrollment bonus or create a payment obligation. Kate will review your training and Placement history before confirming eligibility. Bridge Training is optional and is not required for Master Program enrollment or certification.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/reiki-master-program" className="button-pill">Return to the program</Link>
          <a href="mailto:kate@bethelightness.com" className="button-pill">Email Kate</a>
        </div>
      </section>
    );
  }

  return (
    <form action={action} onReset={(event) => event.preventDefault()} aria-busy={pending} className="min-w-0 rounded-[28px] border border-[var(--color-line)] bg-[var(--color-cream)] p-6 sm:p-10">
      <p className="mb-3 text-[0.72rem] font-bold font-brand uppercase tracking-[0.18em] text-[var(--color-muted)]">Enrollment application for review</p>
      <h2 className="display-section-title">Tell Kate a little about your path.</h2>
      <p className="mt-4 leading-relaxed text-[var(--color-muted)]">All fields are required unless marked optional. Please leave medical or other sensitive personal details out of this form.</p>
      <FormSecurityFields />
      {state.status === "error" && <p role="alert" className="mt-6 rounded-[16px] border border-[#b8887e] bg-[#f5e8e3] p-4 text-[#763c32]">{state.message}</p>}

      <div className="mt-7 grid gap-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="name" className="mb-2 block font-medium">Name</label>
            <input id="name" name="name" type="text" autoComplete="name" required minLength={2} maxLength={120} value={values.name} onChange={(event) => update("name", event.target.value)} aria-invalid={Boolean(state.errors.name)} aria-describedby={state.errors.name ? "name-error" : undefined} className={fieldClass} />
            {error("name")}
          </div>
          <div>
            <label htmlFor="email" className="mb-2 block font-medium">Email address</label>
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} value={values.email} onChange={(event) => update("email", event.target.value)} aria-invalid={Boolean(state.errors.email)} aria-describedby={state.errors.email ? "email-error" : undefined} className={fieldClass} />
            {error("email")}
          </div>
        </div>
        <div>
          <label htmlFor="reikiTraining" className="mb-2 block font-medium">What Reiki training have you completed?</label>
          <p id="reikiTraining-hint" className="mb-3 text-sm leading-relaxed text-[var(--color-muted)]">Share your level, lineage and when you trained, or tell Kate if you are unsure. This helps begin the eligibility conversation.</p>
          <textarea id="reikiTraining" name="reikiTraining" rows={5} required maxLength={4000} value={values.reikiTraining} onChange={(event) => update("reikiTraining", event.target.value)} aria-invalid={Boolean(state.errors.reikiTraining)} aria-describedby={`reikiTraining-hint${state.errors.reikiTraining ? " reikiTraining-error" : ""}`} className={fieldClass} />
          {error("reikiTraining")}
        </div>
        <div>
          <label htmlFor="holyFirePlacements" className="mb-2 block font-medium">Have you previously received qualifying Holy Fire® III Reiki Level I and II Placements?</label>
          <p id="holyFirePlacements-hint" className="mb-3 text-sm leading-relaxed text-[var(--color-muted)]">Your answer is a self-report for Kate to review. This program welcomes qualified Reiki Level II practitioners from all Reiki lineages. Bridge Training is optional, including if you have not received Holy Fire® III Level I and II Placements.</p>
          <select id="holyFirePlacements" name="holyFirePlacements" required value={values.holyFirePlacements} onChange={(event) => update("holyFirePlacements", isReikiMasterPlacementStatus(event.target.value) ? event.target.value : "")} aria-invalid={Boolean(state.errors.holyFirePlacements)} aria-describedby={`holyFirePlacements-hint${values.holyFirePlacements ? " holyFirePlacements-review" : ""}${state.errors.holyFirePlacements ? " holyFirePlacements-error" : ""}`} className={fieldClass}>
            <option value="" disabled>Select your Placement history</option>
            {reikiMasterPlacementOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          {error("holyFirePlacements")}
          {values.holyFirePlacements && (
            <div id="holyFirePlacements-review" role="status" aria-live="polite" className="mt-4 rounded-[16px] border border-[var(--color-line)] bg-[var(--color-blush)] p-4 text-sm leading-relaxed text-[var(--color-muted)]">
              {values.holyFirePlacements === "already_received" && <p>If you have already received qualifying Holy Fire® III Reiki Level I and II Placements, additional Bridge Training is not needed. This answer does not automatically establish eligibility or secure an enrollment bonus.</p>}
              {values.holyFirePlacements === "needs_bridge" && <>
                <p>Bridge Training is optional. You may apply for the Master Program without taking it. If you trained in another Reiki lineage, you may choose the Bridge to become familiar with the Holy Fire® III approach and receive its Level I and II Placements before Master training.</p>
                <p className="mt-3">Founding Cohort Bridge Training is $111 for the live group option or the recorded educational portion with approved Placement arrangements. Private Bridge Training by appointment is $222.</p>
                <p className="mt-3">The alternative method for receiving Placements remains pending confirmation of applicable Holy Fire® III teaching guidelines. An educational recording alone does not complete the Placements included in the optional Bridge Training. Kate will review the appropriate arrangements with you.</p>
              </>}
              {values.holyFirePlacements === "unsure" && <p>Kate can review your training and Placement history and help you decide whether the optional Bridge would be useful. Selecting this answer does not determine your eligibility or add a Bridge Training purchase.</p>}
            </div>
          )}
        </div>
        <div>
          <label htmlFor="questions" className="mb-2 block font-medium">What would you like to ask Kate? <span className="font-normal text-[var(--color-muted)]">(optional)</span></label>
          <textarea id="questions" name="questions" rows={4} maxLength={2000} value={values.questions} onChange={(event) => update("questions", event.target.value)} aria-invalid={Boolean(state.errors.questions)} aria-describedby={state.errors.questions ? "questions-error" : undefined} className={fieldClass} />
          {error("questions")}
        </div>
        <div>
          <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-[16px] border border-[var(--color-line)] p-4 leading-relaxed">
            <input type="checkbox" name="contactConsent" value="yes" required checked={values.contactConsent} onChange={(event) => update("contactConsent", event.target.checked)} aria-invalid={Boolean(state.errors.contactConsent)} aria-describedby={`contactConsent-hint${state.errors.contactConsent ? " contactConsent-error" : ""}`} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-forest)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-forest)]" />
            <span>Kate may contact me by email about the Reiki Master Teacher Program and my application.</span>
          </label>
          <p id="contactConsent-hint" className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">This form sends your details to The Lightness of Being for a personal follow-up about this program. It does not subscribe you to general marketing emails.</p>
          {error("contactConsent")}
        </div>
      </div>

      {securityWidget}
      <button type="submit" disabled={pending} className="button-pill mt-7 min-h-12 w-full disabled:cursor-wait disabled:opacity-60 sm:w-auto">{pending ? "Saving your application…" : "Submit application for review"}</button>
      <p className="mt-4 text-sm leading-relaxed text-[var(--color-muted)]">Checkout is inactive. No payment is collected. Applying does not reserve a place or secure a first-three enrollment bonus.</p>
      <p className="mt-4 text-sm leading-relaxed text-[var(--color-muted)]">Prefer email? <a href="mailto:kate@bethelightness.com" className="font-semibold underline underline-offset-4">Contact Kate directly</a>.</p>
    </form>
  );
}
