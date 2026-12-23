"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { FormSecurityFields } from "@/components/form-security-fields";
import { reikiMasterEnrollmentTerms } from "@/lib/reiki-master-enrollment-terms";
import { quoteReikiMasterTuitionForPhase, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";
import { formatReikiMasterMoney } from "@/lib/reiki-master-program";
import type { ReikiMasterAdmissionMethod } from "@/lib/reiki-master-admission";
import {
  createReikiMasterFinancialDisclosure,
  parseReikiMasterAgreementDetails,
  ReikiMasterAgreementValidationError,
  REIKI_MASTER_ELECTRONIC_DELIVERY_ACKNOWLEDGMENT,
  REIKI_MASTER_ELECTRONIC_DELIVERY_TEXT,
  REIKI_MASTER_OPERATOR_ADDRESS,
  type ReikiMasterAgreementField,
  type ReikiMasterSelectedAgreement,
} from "@/lib/reiki-master-selected-agreement";

type Draft = {
  id: string;
  selectedAgreementHash: string;
  expiresAt: string;
  selectedAgreement: ReikiMasterSelectedAgreement;
  binding: string;
};
type FieldErrors = Partial<Record<ReikiMasterAgreementField, string>>;
type AddressValues = Record<ReikiMasterAgreementField, string>;
const addressFields = [
  ["agreementFullName", "Your full name", "name", 160],
  ["agreementAddressLine1", "Street address", "address-line1", 180],
  ["agreementAddressLine2", "Apartment or unit (optional)", "address-line2", 120],
  ["agreementAddressCity", "City or locality", "address-level2", 100],
  ["agreementAddressRegion", "State, province or region", "address-level1", 100],
  ["agreementAddressPostalCode", "ZIP or postal code", "postal-code", 24],
  ["agreementAddressCountry", "Country", "country-name", 80],
] as const;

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
  const disclosure = createReikiMasterFinancialDisclosure(selectedOption, phase);
  const actionable = enabled && !preview;
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  const operation = useRef(0);
  const [values, setValues] = useState<AddressValues>({
    agreementFullName: name || (preview ? "Alex Example" : ""),
    agreementAddressLine1: preview ? "123 Example Lane" : "",
    agreementAddressLine2: "",
    agreementAddressCity: preview ? "Exampletown" : "",
    agreementAddressRegion: preview ? "NY" : "",
    agreementAddressPostalCode: preview ? "10001" : "",
    agreementAddressCountry: "United States",
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pdf, setPdf] = useState<{ draftId: string; url: string } | null>(null);
  const [openedPdf, setOpenedPdf] = useState(false);
  const [accessConfirmed, setAccessConfirmed] = useState(false);
  const [electronicConsent, setElectronicConsent] = useState(false);
  const [pending, setPending] = useState<"prepare" | "pdf" | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<{ kind: "error" | "status"; text: string } | null>(null);
  const binding = JSON.stringify([invitationToken, email, phase, selectedOption, reikiMasterEnrollmentTerms.version, values]);
  const bindingRef = useRef(binding);
  bindingRef.current = binding;
  const previousBinding = useRef(binding);
  const activeDraft = draft?.binding === binding ? draft : null;
  const activePdf = activeDraft && pdf?.draftId === activeDraft.id ? pdf : null;
  const readyForConsent = Boolean(activeDraft && activePdf && openedPdf);
  const canAcknowledge = actionable && readyForConsent && accessConfirmed && electronicConsent && !pending;
  const nextStep = !activeDraft
    ? ["prepare-agreement", "Prepare my agreement"]
    : !activePdf
      ? ["get-agreement", "Get my agreement PDF"]
      : !openedPdf
        ? ["open-agreement", "Open or save my agreement PDF"]
        : !accessConfirmed
          ? ["confirm-access", "Confirm I can open the PDF"]
          : ["confirm-delivery", "Review electronic delivery"];
  const unitedStates = /^(us|usa|united states|united states of america)$/i.test(values.agreementAddressCountry.trim());

  useEffect(() => {
    const lifecycle = mounted;
    const requestSequence = operation;
    lifecycle.current = true;
    return () => { lifecycle.current = false; requestSequence.current++; };
  }, []);
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);
  useEffect(() => {
    if (previousBinding.current === binding) return;
    previousBinding.current = binding;
    operation.current++;
    setDraft(null);
    setPdf(null);
    setOpenedPdf(false);
    setAccessConfirmed(false);
    setElectronicConsent(false);
    setPending(null);
    setFieldErrors({});
    setNotice(null);
  }, [binding]);
  useEffect(() => {
    if (!draft) return;
    const timer = setTimeout(() => {
      operation.current++;
      setDraft(null);
      setPdf(null);
      setOpenedPdf(false);
      setAccessConfirmed(false);
      setElectronicConsent(false);
      setPending(null);
      setNotice({ kind: "error", text: "Your prepared agreement has expired. Prepare a fresh copy before continuing. Your entered details are still here." });
    }, Math.max(0, Date.parse(draft.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [draft]);
  useEffect(() => { if (notice?.kind === "error") errorRef.current?.focus(); }, [notice]);

  function invalidateDocument() {
    operation.current++;
    setDraft(null);
    setPdf(null);
    setOpenedPdf(false);
    setAccessConfirmed(false);
    setElectronicConsent(false);
    setPending(null);
    setNotice(null);
  }

  function updateValue(field: ReikiMasterAgreementField, value: string) {
    invalidateDocument();
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setValues((current) => ({ ...current, [field]: value }));
  }

  function responseErrors(value: unknown): FieldErrors {
    if (!value || typeof value !== "object") return {};
    return Object.fromEntries(addressFields.flatMap(([key]) => {
      const message = (value as Record<string, unknown>)[key];
      return typeof message === "string" && message.length <= 240 ? [[key, message]] : [];
    }));
  }

  async function prepareAgreement() {
    if (!actionable || pending || !formRef.current) return;
    const form = new FormData(formRef.current);
    let details;
    try {
      details = parseReikiMasterAgreementDetails(form);
    } catch (error) {
      setFieldErrors(error instanceof ReikiMasterAgreementValidationError ? error.fieldErrors : {});
      setNotice({ kind: "error", text: "Please check your name and mailing address below. Your details have not been cleared." });
      return;
    }
    const requestedBinding = binding;
    invalidateDocument();
    const attempt = ++operation.current;
    setPending("prepare");
    setFieldErrors({});
    // Preparation has a separate idempotency key and must not consume the
    // checkout's single-use Turnstile response or record any acknowledgment.
    try {
      form.set("requestId", crypto.randomUUID());
    } catch {
      setPending(null);
      setNotice({ kind: "error", text: "This browser couldn’t start your agreement. Open your latest personal link in an updated version of Safari or Chrome. Your application is saved. You can also email Kate for help." });
      return;
    }
    form.delete("cf-turnstile-response");
    form.delete("electronicDeliveryConsent");
    form.delete("agreementPdfAccessConfirmed");
    for (const key of Array.from(form.keys())) if (key.startsWith("acknowledgment_")) form.delete(key);
    const current = () => mounted.current && operation.current === attempt && bindingRef.current === requestedBinding;
    try {
      const response = await fetch("/api/reiki-master/agreement", { method: "POST", body: form, credentials: "same-origin", cache: "no-store" });
      const payload = await response.json();
      if (!current()) return;
      if (!response.ok || payload?.ok !== true) {
        setFieldErrors(responseErrors(payload?.fieldErrors));
        setNotice({ kind: "error", text: typeof payload?.message === "string" && payload.message.length <= 300 ? payload.message : "Your agreement could not be prepared. Check your details and try again." });
        return;
      }
      const prepared = payload.draft as Omit<Draft, "binding">;
      const selected = prepared?.selectedAgreement?.selectedEnrollment;
      if (!prepared?.id || !/^[a-f0-9]{64}$/i.test(prepared.selectedAgreementHash) ||
        !Number.isFinite(Date.parse(prepared.expiresAt)) || Date.parse(prepared.expiresAt) <= Date.now() ||
        prepared.selectedAgreement.version !== reikiMasterEnrollmentTerms.version ||
        selected?.quote.option !== selectedOption || selected.quote.phase !== phase || selected.quote.totalCents !== quote.totalCents ||
        JSON.stringify(selected.quote.paymentsCents) !== JSON.stringify(quote.paymentsCents) ||
        selected.student.email !== email.trim().toLowerCase() || selected.student.fullName !== details.fullName ||
        JSON.stringify(selected.student.address) !== JSON.stringify(details.address)) {
        throw new Error("The prepared agreement does not match the selected details.");
      }
      setDraft({ ...prepared, binding: requestedBinding });
      setNotice({ kind: "status", text: "Your agreement is ready. Get the PDF, then open or save it before acknowledging electronic delivery. Preparing this copy does not accept the agreement or reserve a place." });
    } catch {
      if (current()) setNotice({ kind: "error", text: "Your agreement could not be prepared. Your details are still here. Please try again before continuing to payment." });
    } finally {
      if (current()) setPending(null);
    }
  }

  async function getPdf() {
    if (!actionable || !activeDraft || pending) return;
    const prepared = activeDraft;
    const requestedBinding = binding;
    const attempt = ++operation.current;
    setPending("pdf");
    setNotice(null);
    const form = new FormData();
    form.set("invitationToken", invitationToken);
    form.set("agreementDraftId", prepared.id);
    form.set("selectedAgreementHash", prepared.selectedAgreementHash);
    const current = () => mounted.current && operation.current === attempt && bindingRef.current === requestedBinding;
    try {
      const response = await fetch("/api/reiki-master/agreement/pdf", { method: "POST", body: form, credentials: "same-origin", cache: "no-store" });
      if (!response.ok || !response.headers.get("content-type")?.toLowerCase().includes("application/pdf")) throw new Error("PDF unavailable");
      const blob = await response.blob();
      if (!current()) return;
      if (!blob.size) throw new Error("PDF unavailable");
      setPdf({ draftId: prepared.id, url: URL.createObjectURL(blob) });
      setNotice({ kind: "status", text: "Your PDF is available. Use Open or Save below, then confirm that you can access it. We ask for your acknowledgment; downloading does not prove that you have read it." });
    } catch {
      if (current()) setNotice({ kind: "error", text: "The PDF could not be opened. Please try getting the PDF again. No agreement has been accepted and no payment has been started." });
    } finally {
      if (current()) setPending(null);
    }
  }

  function handleCheckout(event: FormEvent<HTMLFormElement>) {
    if (!canAcknowledge || !activeDraft || Date.parse(activeDraft.expiresAt) <= Date.now()) {
      event.preventDefault();
      if (actionable) setNotice({ kind: "error", text: "Prepare and open your current agreement, confirm PDF access and acknowledge electronic delivery before continuing." });
    }
  }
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
    <form ref={formRef} action={preview || !enabled ? undefined : "/api/reiki-master/checkout"} method="post" onSubmit={handleCheckout} className="space-y-7">
      <input type="hidden" name="invitationToken" value={invitationToken} />
      <input type="hidden" name="agreementVersion" value={reikiMasterEnrollmentTerms.version} />
      <input type="hidden" name="quotedPricePhase" value={phase} />
      <input type="hidden" name="quotedTotalCents" value={quote.totalCents} />
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="agreementDraftId" value={activeDraft?.id || ""} />
      <input type="hidden" name="selectedAgreementHash" value={activeDraft?.selectedAgreementHash || ""} />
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
            return <label key={key} className={`flex cursor-pointer items-start gap-3 rounded-[20px] border p-5 ${selectedOption === key ? "border-[var(--color-text)] bg-[var(--color-rose-soft)]" : "border-[var(--color-line)] bg-[var(--color-surface)]"}`}><input type="radio" name="paymentOption" value={key} checked={selectedOption === key} onChange={() => { invalidateDocument(); setOption(key); }} className="mt-1" /><span><strong className="block">{key === "full" ? "Paid in full" : `${item.installmentCount} monthly payments`}</strong><span className="mt-2 block">{formatReikiMasterMoney(item.initialPaymentCents)}{key !== "full" && " first payment"}</span><span className="mt-2 block text-sm">{formatReikiMasterMoney(item.totalCents)} total tuition</span></span></label>;
          })}
        </div>
      </fieldset>
      <fieldset className="rounded-[24px] border border-[var(--color-line)] p-6" aria-describedby="mailing-address-help">
        <legend className="display-card-title">Your name and mailing address.</legend>
        <p id="mailing-address-help" className="mt-3 text-sm leading-relaxed">These details appear on your enrollment agreement. Street address, city, country and full name are required. State and ZIP are required for United States addresses; other regions and postal codes may be entered where applicable.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {addressFields.map(([field, label, autoComplete, maxLength]) => {
            const optional = field === "agreementAddressLine2" || (!unitedStates && (field === "agreementAddressRegion" || field === "agreementAddressPostalCode"));
            return <label key={field} htmlFor={field} className={`block text-sm font-bold ${field === "agreementFullName" || field === "agreementAddressLine1" || field === "agreementAddressLine2" ? "sm:col-span-2" : ""}`}>
              {label}{optional && field !== "agreementAddressLine2" ? " (if applicable)" : ""}
              <input id={field} name={field} value={values[field]} onChange={(event) => updateValue(field, event.target.value)} autoComplete={autoComplete} maxLength={maxLength} required={!optional} aria-invalid={Boolean(fieldErrors[field])} aria-describedby={fieldErrors[field] ? `${field}-error` : undefined} className="mt-2 block w-full rounded-xl border border-[var(--color-forest)] bg-[var(--color-cream)] p-3 text-[1rem] font-normal text-[var(--color-text)]" />
              {fieldErrors[field] && <span id={`${field}-error`} className="mt-2 block text-sm font-normal text-[var(--color-text)]">{fieldErrors[field]}</span>}
            </label>;
          })}
        </div>
      </fieldset>
      <section aria-labelledby="selected-schedule" className="rounded-[24px] border border-[var(--color-line)] p-6">
        <h2 id="selected-schedule" className="display-card-title">Your selected payment schedule.</h2>
        <p className="mt-3 text-sm leading-relaxed">{quote.installmentCount === 1 ? "The full tuition is due at enrollment." : "The first payment is due at enrollment. Further installments are monthly. The plan ends after the final scheduled payment."}</p>
        <ol className="mt-5 divide-y divide-[var(--color-line)]">{quote.paymentsCents.map((amount, index) => <li key={index} className="flex justify-between gap-4 py-3 text-sm"><span>{index === 0 ? "At enrollment" : `Monthly installment ${index + 1}`}</span><strong>{formatReikiMasterMoney(amount)}</strong></li>)}</ol>
        <p className="mt-4 font-bold">Total tuition: {formatReikiMasterMoney(quote.totalCents)}</p>
        {quote.installmentCount > 1 && <dl className="mt-6 grid gap-4 border-t border-[var(--color-line)] pt-5 sm:grid-cols-2">
          <div><dt className="font-bold">Annual percentage rate</dt><dd className="mt-1 text-2xl font-bold">{disclosure.aprDisplay}%</dd></div>
          <div><dt className="font-bold">Finance charge</dt><dd className="mt-1 text-2xl font-bold">{formatReikiMasterMoney(disclosure.financeChargeCents)}</dd></div>
          <div><dt>Cash tuition</dt><dd className="font-bold">{formatReikiMasterMoney(disclosure.cashPriceCents)}</dd></div>
          <div><dt>Initial payment</dt><dd className="font-bold">{formatReikiMasterMoney(disclosure.initialPaymentCents)}</dd></div>
          <div><dt>Amount financed</dt><dd className="font-bold">{formatReikiMasterMoney(disclosure.amountFinancedCents)}</dd></div>
          <div><dt>Total of future payments</dt><dd className="font-bold">{formatReikiMasterMoney(disclosure.totalFuturePaymentsCents)}</dd></div>
          <div className="sm:col-span-2"><dt>Total sale price, including your initial payment</dt><dd className="font-bold">{formatReikiMasterMoney(disclosure.totalSalePriceCents)}</dd></div>
        </dl>}
        {quote.installmentCount > 1 && <p className="mt-4 text-sm leading-relaxed">APR expresses the cost of paying over time as an annual rate. The finance charge is already included in your fixed plan total. No voluntary discount or refund is offered solely for paying ahead. Any early-payment right or credit required by applicable law will be honored.</p>}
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
        <div className="mt-6 border-t border-[var(--color-line)] pt-5">
          <p className="text-sm leading-relaxed">Prepare a complete copy with your selected tuition and mailing details before accepting. Preparing or opening it does not accept the agreement or reserve a place. Changes to your details or tuition selection require a fresh copy.</p>
          <button id="prepare-agreement" type="button" onClick={prepareAgreement} disabled={!actionable || Boolean(pending)} className="button-pill mt-4 scroll-mt-32 disabled:cursor-not-allowed disabled:opacity-60">{pending === "prepare" ? "Preparing your agreement…" : "Prepare my agreement"}</button>
          {actionable && !activeDraft && <p className="mt-3 text-sm leading-relaxed">Once you prepare your agreement, you’ll have 15 minutes to open the PDF, review it and continue to payment. If you need more time, you can prepare a fresh copy here.</p>}
          {preview && <a href={`/api/reiki-master/agreement/sample?paymentOption=${selectedOption}&phase=${phase}`} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="mt-4 block min-h-12 py-3 underline">Open a synthetic sample agreement (PDF)</a>}
        </div>
        {activeDraft && <div className="mt-5 rounded-2xl border border-[var(--color-line)] bg-[var(--color-cream)] p-5">
          <p className="font-bold">Prepared for {activeDraft.selectedAgreement.selectedEnrollment.student.fullName}</p>
          <p className="mt-2 text-sm">{Object.values(activeDraft.selectedAgreement.selectedEnrollment.student.address).filter(Boolean).join(", ")}</p>
          <h3 className="mt-5 font-bold">Estimated payment dates</h3>
          <p className="mt-2 text-sm leading-relaxed">{activeDraft.selectedAgreement.selectedEnrollment.paymentTiming}</p>
          <ol className="mt-3 space-y-2">{activeDraft.selectedAgreement.selectedEnrollment.estimatedPayments.map((payment) => <li key={payment.number} className="flex justify-between gap-3 text-sm"><span>Payment {payment.number} · {payment.estimatedDate} (estimated)</span><strong>{formatReikiMasterMoney(payment.amountCents)}</strong></li>)}</ol>
          <p className="mt-4 text-sm">This prepared copy expires {new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }).format(new Date(activeDraft.expiresAt))} ET.</p>
          <button id="get-agreement" type="button" onClick={getPdf} disabled={!actionable || Boolean(pending)} className="button-pill mt-4 scroll-mt-32 disabled:opacity-60">{pending === "pdf" ? "Getting your PDF…" : activePdf ? "Get the PDF again" : "Get my agreement PDF"}</button>
          {activePdf && <div className="mt-4 flex flex-wrap gap-4"><a id="open-agreement" href={activePdf.url} target="_blank" rel="noopener noreferrer" onClick={() => setOpenedPdf(true)} className="min-h-12 scroll-mt-32 py-3 underline">Open agreement PDF</a><a href={activePdf.url} download="reiki-rising-selected-agreement.pdf" onClick={() => setOpenedPdf(true)} className="min-h-12 py-3 underline">Save agreement PDF</a></div>}
        </div>}
      </section>
      {notice && <div ref={errorRef} tabIndex={-1} role={notice.kind === "error" ? "alert" : "status"} aria-live={notice.kind === "error" ? "assertive" : "polite"} className="rounded-2xl border border-[var(--color-forest)] bg-[var(--color-rose-soft)] p-5 text-sm leading-relaxed">
        <p>{notice.text}</p>
        {Object.keys(fieldErrors).length > 0 && <ul className="mt-3 list-disc pl-5">{addressFields.filter(([field]) => fieldErrors[field]).map(([field]) => <li key={field}><a href={`#${field}`} className="underline">{fieldErrors[field]}</a></li>)}</ul>}
      </div>}
      <fieldset className="rounded-[24px] border border-[var(--color-line)] p-6">
        <legend className="display-card-title">Keep your agreement and choose electronic delivery.</legend>
        <p className="mt-3 text-sm leading-relaxed">{activeDraft?.selectedAgreement.selectedEnrollment.electronicDelivery.text || REIKI_MASTER_ELECTRONIC_DELIVERY_TEXT}</p>
        <p className="mt-3 text-sm">Paper requests: {REIKI_MASTER_OPERATOR_ADDRESS}.</p>
        <label className="mt-5 flex items-start gap-3 text-sm leading-relaxed"><input id="confirm-access" type="checkbox" name="agreementPdfAccessConfirmed" value="yes" required checked={accessConfirmed && readyForConsent} disabled={!actionable || !readyForConsent || Boolean(pending)} onChange={(event) => { setAccessConfirmed(event.target.checked); setElectronicConsent(false); }} className="mt-1 scroll-mt-32" /><span>I opened the prepared PDF and can save or print it. This is my acknowledgment of access.</span></label>
        <label className="mt-4 flex items-start gap-3 text-sm leading-relaxed"><input id="confirm-delivery" type="checkbox" name="electronicDeliveryConsent" value="yes" required checked={electronicConsent && accessConfirmed && readyForConsent} disabled={!actionable || !readyForConsent || !accessConfirmed || Boolean(pending)} onChange={(event) => setElectronicConsent(event.target.checked)} className="mt-1 scroll-mt-32" /><span>{REIKI_MASTER_ELECTRONIC_DELIVERY_ACKNOWLEDGMENT}</span></label>
        {!readyForConsent && <p className="mt-3 text-sm">Prepare your agreement and use its Open or Save link before acknowledging access and electronic delivery.</p>}
      </fieldset>
      <fieldset key={`${binding}-${activeDraft?.id || "unprepared"}`} disabled={!canAcknowledge}>
        <legend className="display-card-title">Please review and acknowledge.</legend>
        <div className="mt-5 space-y-4">{acknowledgments.map(([key, label]) => <label key={key} className="flex items-start gap-3 text-sm leading-relaxed"><input key={`${key}-${selectedOption}`} type="checkbox" name={`acknowledgment_${key}`} value="yes" required className="mt-1" /><span>{label}</span></label>)}</div>
      </fieldset>
      {securityWidget}
      {actionable && <div role="status" className="rounded-2xl bg-[var(--color-cream)] p-5 leading-relaxed">
        {pending ? <p>{pending === "prepare" ? "Preparing your agreement…" : "Getting your PDF…"}</p> : !canAcknowledge
          ? <p>Before you can pay, there’s a step to finish above. <a className="font-bold underline" href={`#${nextStep[0]}`}>{nextStep[1]}</a></p>
          : <p>Take your time reviewing the details. The 30-minute payment window starts only when you continue to Stripe. If the payment page expires, close it and check with Kate before trying again.</p>}
      </div>}
      <button className="button-pill disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={!canAcknowledge}>{preview || !enabled ? "Preview only · payment is inactive" : "Continue to secure payment"}</button>
      <p className="text-sm leading-relaxed text-[var(--color-muted)]">Questions before deciding? Contact kate@bethelightness.com. You will receive a copy of your accepted agreement with your enrollment confirmation.</p>
    </form>
  );
}
