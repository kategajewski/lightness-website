import Link from "next/link";
import { PageShell } from "@/components/page-shell";
export const dynamic = "force-dynamic";
export const metadata = { title: "Reiki Rising | Enrollment Help", robots: { index: false, follow: false }, referrer: "same-origin" as const };
const issues = {
  application_unavailable: { title: "Let’s check your next step.", description: "We could not confirm that your certificate and training details were saved. Please contact Kate before submitting again if you are unsure whether your form completed." },
  invitation_required: { title: "Please begin from the enrollment page.", description: "Open the program’s enrollment form to continue with your certificate and training details." },
  security_check: { title: "Please complete the security check.", description: "Return to the enrollment page and complete its security check before continuing." },
  certificate_required: { title: "Your Reiki II certificate is needed.", description: "Choose a clear copy of your certificate before continuing. If you cannot find it, message Kate to discuss your training before paying." },
  certificate_invalid: { title: "Let’s try a different certificate file.", description: "Please use a clear PDF, JPG or PNG up to 3 MB. If you need help with your document, contact Kate before submitting it again." },
  application_details: { title: "Please check your training details.", description: "Complete the required training questions and acknowledgments before continuing. If you are unsure about an answer, Kate can help." },
  eligibility_review: { title: "Let’s talk about your training first.", description: "Your details need a personal conversation with Kate before continuing to payment. Share your training history and choose whether you would prefer an email or phone reply." },
  already_submitted: { title: "Let’s pick up where you left off.", description: "We found an earlier submission. Please don’t fill out the application or upload your certificate again." },
} as const;
export default async function ReikiMasterApplicationHelpPage({ searchParams }: { searchParams: Promise<{issue?: string}> }) {
  const { issue } = await searchParams;
  const copy = typeof issue === "string" && Object.hasOwn(issues, issue) ? issues[issue as keyof typeof issues] : issues.application_unavailable;
  const returning = issue === "already_submitted";
  return <PageShell eyebrow="Reiki Rising enrollment support" title={copy.title} description={copy.description}>
    <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
      {returning ? <>
        <h2 className="display-section-title">Have your personal enrollment link?</h2>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">If you never reached Stripe or your earlier checkout expired without payment, open your latest personal enrollment link in a new tab and prepare a fresh agreement.</p>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">If you can’t find your link, still have a checkout open or aren’t sure whether a payment went through, message Kate before trying again.</p>
      </> : <>
        <h2 className="display-section-title">There is space for your questions.</h2>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">A certificate upload is not a payment or a place reservation. If you do not have a certificate or are not sure you qualify, contact Kate before paying. Tell her about your training and select email or phone for your preferred reply.</p>
      </>}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/reiki-master-program/questions" className="button-pill">Message Kate</Link>
        {!returning && <Link href="/reiki-master-program/inquire" className="button-pill button-pill-secondary">Back to Enrollment</Link>}
      </div>
    </section>
  </PageShell>;
}
