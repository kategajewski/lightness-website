"use client";

import { useState, type ReactNode } from "react";
import type { ReikiMasterBridgeOption } from "@/lib/reiki-master-bridge";
import { reikiMasterBridgeAgreement } from "@/lib/reiki-master-bridge-agreement";
import { formatReikiMasterMoney, reikiMasterProgram } from "@/lib/reiki-master-program";

export type ReikiMasterBridgeFormOption = {
  key: ReikiMasterBridgeOption;
  amountCents: number;
  complimentaryGroup: boolean;
};
type Props = {
  invitationToken?: string;
  options: readonly ReikiMasterBridgeFormOption[];
  defaultOption?: ReikiMasterBridgeOption;
  selectedOption?: ReikiMasterBridgeOption;
  onOptionChange?: (option: ReikiMasterBridgeOption) => void;
  preview?: boolean;
  headingLevel?: 2 | 3;
  securityFields?: ReactNode;
  securityWidget?: ReactNode;
};
const labels: Record<ReikiMasterBridgeOption, string> = {
  group: "Live group Bridge Training",
  private: "Private Bridge Training by appointment",
  recorded: "Recorded education with approved Placement arrangements",
};
const date = (value: string) => new Intl.DateTimeFormat("en-US", { timeZone: reikiMasterProgram.timeZone, month: "long", day: "numeric", year: "numeric" }).format(new Date(value.length === 10 ? `${value}T12:00:00Z` : value));
const time = (value: string) => new Intl.DateTimeFormat("en-US", { timeZone: reikiMasterProgram.timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(value));

// Actual options and amounts come only from the server's reviewed contexts and
// canonical quote helper. A preview supplies explicitly illustrative options.
// The POST independently rechecks all eligibility, prices, bonuses and terms.
export function ReikiMasterBridgePurchaseForm({ invitationToken, options, defaultOption = "group", selectedOption, onOptionChange, preview = false, headingLevel = 2, securityFields, securityWidget }: Props) {
  const [internalSelectedKey, setSelectedKey] = useState<ReikiMasterBridgeOption>(defaultOption);
  const selectedKey = selectedOption ?? internalSelectedKey;
  const selected = options.find((option) => option.key === selectedKey) ?? options[0];
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return <form action={preview ? undefined : "/api/reiki-master/bridge"} method="post" onSubmit={preview ? (event) => event.preventDefault() : undefined} className="space-y-6">
    {!preview && <>{securityFields}<input type="hidden" name="invitationToken" value={invitationToken} /><input type="hidden" name="agreementVersion" value={reikiMasterBridgeAgreement.version} /></>}
    {preview && <p className="rounded-[22px] bg-[var(--color-rose-soft)] p-5 text-sm leading-relaxed">Proposed wording and form for review. You can compare the example options below. Agreement acceptance and enrollment are disabled. Private and recorded options illustrate how individually reviewed arrangements would appear; this preview approves no appointment or alternative Placement delivery method.</p>}
    <p className="rounded-[22px] bg-[var(--color-rose-soft)] p-5 leading-relaxed"><strong>Bridge Training is optional.</strong> It offers additional Holy Fire® III education and Level I &amp; II Placements for Reiki Level II practitioners from other lineages. You may enroll in and complete the Master Program without taking it, subject to the Master Program&apos;s own eligibility and certification requirements.</p>
    <fieldset><legend className="display-card-title">Your optional Bridge choices.</legend><div className="mt-5 grid gap-4 sm:grid-cols-2">{options.map((option) => <label key={option.key} className={`flex items-start gap-3 rounded-[24px] border p-6 ${selected?.key === option.key ? "border-[var(--color-text)] bg-[var(--color-rose-soft)]" : "border-[var(--color-line)] bg-[var(--color-surface)]"}`}><input type="radio" name="bridgeOption" value={option.key} checked={selected?.key === option.key} onChange={() => { setSelectedKey(option.key); onOptionChange?.(option.key); }} required className="mt-1" /><span><strong className="block">{labels[option.key]}</strong><span className="mt-3 block">{option.complimentaryGroup ? "Included founding group Bridge bonus" : formatReikiMasterMoney(option.amountCents)}</span></span></label>)}</div></fieldset>
    {!options.length && <p className="rounded-[22px] bg-[var(--color-rose-soft)] p-5">No reviewed Bridge option is currently available. Please contact Kate before making a purchase.</p>}
    {selected && <p className="rounded-[22px] border border-[var(--color-line)] p-5" aria-live="polite"><strong>Your selected option: {labels[selected.key]}.</strong><span className="mt-2 block">{selected.complimentaryGroup ? "Your confirmed founding group Bridge bonus covers this group option. No Bridge tuition payment is due." : `Separate Bridge tuition: ${formatReikiMasterMoney(selected.amountCents)}.`}</span></p>}
    <p className="leading-relaxed">The live group meets {date(reikiMasterProgram.bridgeStarts)} from {time(reikiMasterProgram.bridgeStarts)}–{time(reikiMasterProgram.bridgeEnds)} ET, with registration closing {date(reikiMasterProgram.liveBridgeRegistrationEnds)} at {time(reikiMasterProgram.liveBridgeRegistrationEnds)} ET. If you choose Bridge Training, complete the preparation and Level I &amp; II Placements included in your chosen training by {date(reikiMasterProgram.bridgeCompletionDate)}. Recorded education does not replace those Placements.</p>
    <section className="rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6"><Heading className="display-card-title">Your separate Bridge agreement.</Heading><p className="mt-3 text-sm">Version: {reikiMasterBridgeAgreement.version}. Keep a copy for your separate Bridge records.</p>{reikiMasterBridgeAgreement.sections.map((section) => <details key={section.title} className="mt-4 border-t border-[var(--color-line)] pt-4"><summary className="cursor-pointer py-2 font-bold">{section.title}</summary>{section.paragraphs.map((paragraph) => <p key={paragraph} className="mt-3 text-sm leading-relaxed">{paragraph}</p>)}</details>)}</section>
    <fieldset disabled={preview} className="space-y-6">
      <legend className="display-card-title">Please review and acknowledge.</legend>
      <label className="flex items-start gap-3 text-sm leading-relaxed"><input key={selected?.key} type="checkbox" name="bridgeAcknowledgment" value="yes" required className="mt-1" /><span>I am choosing optional Bridge Training. I have read its separate agreement, the price of my selected option and its preparation requirements. I understand Bridge Training is not required for Master Program enrollment or certification. This purchase does not enroll me in the Master Program, reserve a Master place or confirm completion of any Placement.</span></label>
      <label className="block font-bold">Your full name<input name="agreementFullName" autoComplete="name" minLength={2} maxLength={160} required className="mt-2 block w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] p-3 font-normal" /></label>
    </fieldset>
    {!preview && securityWidget}<button className="button-pill disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={preview || !options.length}>{preview ? "Preview only · Bridge enrollment is inactive" : "Continue with my selected Bridge option"}</button>
  </form>;
}
