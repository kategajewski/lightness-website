import Link from "next/link";
import { PageShell } from "@/components/page-shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reiki Rising | Payment Support", robots: { index: false, follow: false }, referrer: "same-origin" as const };

const issues = {
  enrollment_unavailable: { title: "Enrollment payments are unavailable.", description: "Please contact Kate about the current enrollment window and your next steps." },
  bridge_unavailable: { title: "Bridge payments are unavailable.", description: "Please contact Kate to review the appropriate preparation and registration arrangements." },
  invitation_required: { title: "Return to your personal invitation.", description: "Use your latest personal link to review your enrollment or Bridge preparation." },
  checkout_cancelled: { title: "Before you try again.", description: "Your Stripe checkout may still be open. Please don’t start another payment while it’s open or if you’re unsure whether a payment went through." },
  security_check: { title: "Let’s complete the security check.", description: "Reopen your personal invitation and complete its security check before continuing. If it does not work, Kate can help." },
  quote_changed: { title: "Please review your current tuition.", description: "The tuition on your enrollment page has changed. Reopen your personal invitation to review the current amount and agreement before continuing. No new payment page was opened." },
  payment_unavailable: { title: "Your payment page needs another look.", description: "We could not open the Master payment page. Please contact Kate before trying another payment so your reservation and any earlier attempt can be checked." },
  bridge_payment_unavailable: { title: "Your Bridge payment needs another look.", description: "We could not open this Bridge payment. Please contact Kate before attempting another purchase so your reviewed arrangements and any earlier order can be checked." },
} as const;

export default async function ReikiMasterPaymentHelpPage({ searchParams }: { searchParams: Promise<{ issue?: string }> }) {
  const { issue } = await searchParams;
  const copy = typeof issue === "string" && Object.hasOwn(issues, issue) ? issues[issue as keyof typeof issues] : issues.payment_unavailable;
  const cancelled = issue === "checkout_cancelled";
  return <PageShell eyebrow="Reiki Rising enrollment support" title={copy.title} description={copy.description}>
    <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
      <h2 className="display-section-title">We can check your next step together.</h2>
      {cancelled ? <>
        <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">Check your email for a receipt or enrollment confirmation. If you have one or you’re unsure, contact Kate before trying again.</p>
        <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">Once your checkout has expired without payment or Kate confirms it’s safe to continue, open your latest personal enrollment link in a new tab and prepare a fresh agreement. There’s no need to upload your certificate again.</p>
      </> : <>
        <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">If you reached a Stripe payment page, check your email for a receipt or verified confirmation. Contact Kate if you are unsure whether a payment completed. Opening another purchase may create a duplicate charge.</p>
        <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">This support page does not confirm a charge, an enrollment, a reserved place or an enrollment bonus. Keep your personal invitation private and use your latest link when Kate confirms you are ready to continue.</p>
      </>}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/contact?inquiryType=training&subject=Reiki%20Rising%20payment%20support" className="button-pill">Contact Kate</Link>
        {!cancelled && <Link href="/reiki-master-program" className="button-pill button-pill-secondary">Back to the Program</Link>}
      </div>
    </section>
  </PageShell>;
}
