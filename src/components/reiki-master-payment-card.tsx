type Props = {
  stage?: "open" | "apply";
  available?: boolean;
  preview?: boolean;
  headingLevel?: 2 | 3;
  updateId?: string;
  action?: (formData: FormData) => void | Promise<void>;
};

export function ReikiMasterPaymentCard({ stage = "open", available = true, preview = false, headingLevel = 2, updateId, action }: Props) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
      <Heading className="display-section-title">A secure place to update your card.</Heading>
      <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">Stripe handles your card details securely. Your card number is not collected or stored on this website. Your agreed tuition amount and payment schedule stay the same.</p>
      {available ? <form action={action} className="mt-6">
        {stage === "apply" && <><input type="hidden" name="updateId" value={updateId ?? ""} /><p className="mb-5 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">If you added a new card in Stripe, apply it to this Master tuition plan to complete the update.</p></>}
        <button type="submit" className="button-pill" disabled={preview}>{stage === "apply" ? "Apply My Updated Card" : "Update My Payment Card"}</button>
      </form> : <p className="mt-5 leading-relaxed text-[var(--color-muted)]">Online payment updates are not available for this account right now. Kate can help you review your payment arrangements.</p>}
      <p className="mt-6 max-w-[45rem] text-sm leading-relaxed text-[var(--color-muted)]">Updating your card does not by itself confirm that an overdue payment has been collected. If you need an alternative arrangement, please contact Kate. No late fee is added.</p>
      {preview && <p className="mt-5 max-w-[45rem] text-sm leading-relaxed text-[var(--color-muted)]">Review only. The first button will open a Stripe-hosted card form in the live flow. Stripe controls that separate screen. After saving a card there, students return here and apply it to their Master plan. These preview buttons are disabled.</p>}
    </section>
  );
}
