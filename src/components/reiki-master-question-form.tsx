"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { submitReikiMasterQuestion } from "@/app/reiki-master-program/questions/actions";
import { FormSecurityFields } from "@/components/form-security-fields";
import { initialReikiMasterQuestionState, type ReikiMasterQuestionValues } from "@/lib/reiki-master-questions";

const fieldClass = "min-h-12 w-full min-w-0 rounded-[16px] border border-[var(--color-line)] bg-[var(--color-surface)] px-4 py-3 text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-text)]";

export function ReikiMasterQuestionForm({ securityWidget, preview = false }: { securityWidget?: ReactNode; preview?: boolean }) {
  const [state, action, pending] = useActionState(submitReikiMasterQuestion, initialReikiMasterQuestionState);
  const [values, setValues] = useState<ReikiMasterQuestionValues>({ name: "", email: "", message: "", preferredContact: "email", phone: "", contactConsent: false });
  const savedHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (state.status === "saved") savedHeading.current?.focus();
    if (state.status === "error") (window as Window & { turnstile?: { reset: () => void } }).turnstile?.reset();
  }, [state]);
  const update = <K extends keyof ReikiMasterQuestionValues>(key: K, value: ReikiMasterQuestionValues[K]) => setValues((old) => ({ ...old, [key]: value }));
  const error = (key: keyof ReikiMasterQuestionValues) => state.errors[key] ? <p id={`question-${key}-error`} className="mt-2 text-sm text-[#763c32]">{state.errors[key]}</p> : null;
  const describedBy = (key: keyof ReikiMasterQuestionValues) => state.errors[key] ? `question-${key}-error` : undefined;
  if (state.status === "saved") return <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
    <p className="text-sm font-bold font-brand uppercase tracking-widest">Question received</p>
    <h2 ref={savedHeading} tabIndex={-1} className="display-section-title mt-4">Thank you for reaching out.</h2>
    <p role="status" className="mt-5 leading-relaxed">{state.message}</p>
    <p className="mt-4 leading-relaxed text-[var(--color-muted)]">This message does not enroll you in the program or reserve a place. Kate can help you decide on your next step.</p>
    <Link href="/reiki-master-program" className="button-pill mt-7">Return to the Program</Link>
  </section>;
  return <form action={preview ? undefined : action} onSubmit={preview ? (event) => event.preventDefault() : undefined} onReset={(event) => event.preventDefault()} aria-busy={pending} className="min-w-0 space-y-6 rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
    <div><p className="text-sm font-bold font-brand uppercase tracking-widest">A conversation with Kate</p><h2 className="display-section-title mt-4">Tell me a little about your path.</h2><p className="mt-4 leading-relaxed text-[var(--color-muted)]">Share your training and what you are unsure about. Please leave medical or other sensitive personal details out of this form.</p></div>
    {preview && <p className="rounded-[20px] bg-[var(--color-rose-soft)] p-4 text-sm leading-relaxed">Review only. You can explore the contact options below. Sending is disabled and no message is saved.</p>}
    {!preview && <FormSecurityFields />}
    {state.status === "error" && <p role="alert" className="rounded-[20px] bg-[var(--color-rose-soft)] p-4">{state.message}</p>}
    <div className="grid gap-5 sm:grid-cols-2"><label className="block font-bold" htmlFor="question-name">Name<input id="question-name" name="name" autoComplete="name" minLength={2} maxLength={120} required value={values.name} onChange={(event) => update("name", event.target.value)} aria-invalid={Boolean(state.errors.name)} aria-describedby={describedBy("name")} className={`${fieldClass} mt-2 font-normal`} />{error("name")}</label><label className="block font-bold" htmlFor="question-email">Email address<input id="question-email" name="email" type="email" autoComplete="email" maxLength={254} required value={values.email} onChange={(event) => update("email", event.target.value)} aria-invalid={Boolean(state.errors.email)} aria-describedby={describedBy("email")} className={`${fieldClass} mt-2 font-normal`} />{error("email")}</label></div>
    <label htmlFor="question-message" className="block font-bold">What would you like to ask Kate?<textarea id="question-message" name="message" required minLength={10} maxLength={4000} rows={5} value={values.message} onChange={(event) => update("message", event.target.value)} aria-invalid={Boolean(state.errors.message)} aria-describedby={describedBy("message")} className={`${fieldClass} mt-2 font-normal`} />{error("message")}</label>
    <fieldset aria-describedby={describedBy("preferredContact")}><legend className="font-bold">How would you prefer Kate to reply?</legend><div className="mt-3 flex flex-wrap gap-3">{(["email", "phone"] as const).map((method) => <label key={method} className="flex min-h-12 items-center gap-3 rounded-[16px] border border-[var(--color-line)] px-4 py-3"><input type="radio" name="preferredContact" value={method} checked={values.preferredContact === method} onChange={() => update("preferredContact", method)} required />{method === "email" ? "Email" : "Phone"}</label>)}</div>{error("preferredContact")}</fieldset>
    {values.preferredContact === "phone" && <div><label htmlFor="question-phone" className="block font-bold">Phone number<input id="question-phone" name="phone" type="tel" autoComplete="tel" maxLength={40} required value={values.phone} onChange={(event) => update("phone", event.target.value)} aria-invalid={Boolean(state.errors.phone)} aria-describedby={`question-phone-hint${state.errors.phone ? " question-phone-error" : ""}`} className={`${fieldClass} mt-2 font-normal`} /></label><p id="question-phone-hint" className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">Include your country or area code. Please include your email too, in case Kate cannot reach you by phone.</p>{error("phone")}</div>}
    <div><label className="flex min-h-12 items-start gap-3 rounded-[16px] border border-[var(--color-line)] p-4 leading-relaxed"><input type="checkbox" name="contactConsent" value="yes" required checked={values.contactConsent} onChange={(event) => update("contactConsent", event.target.checked)} aria-invalid={Boolean(state.errors.contactConsent)} aria-describedby={`question-consent-hint${state.errors.contactConsent ? " question-contactConsent-error" : ""}`} className="mt-1 size-5 shrink-0" /><span>Kate may contact me about my question using my preferred contact method.</span></label><p id="question-consent-hint" className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">Your message is for a personal reply about this program. It does not subscribe you to marketing emails.</p>{error("contactConsent")}</div>
    {!preview && securityWidget}<button type="submit" disabled={pending || preview} className="button-pill min-h-12 disabled:cursor-not-allowed disabled:opacity-60">{preview ? "Preview only · sending is inactive" : pending ? "Saving your question…" : "Send My Question to Kate"}</button>
    <p className="text-sm leading-relaxed text-[var(--color-muted)]">No payment is collected and no place is reserved by this message. Prefer to email directly? <a href="mailto:kate@bethelightness.com" className="font-bold underline underline-offset-4">Email Kate</a>.</p>
  </form>;
}
