import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import styles from "@/components/reiki-master-review.module.css";
import { ReikiMasterPaymentCard } from "@/components/reiki-master-payment-card";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Private Reiki Rising Screen Review",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  referrer: "no-referrer" as const,
};

function isLocalReikiMasterReviewAllowed(enabled: string | undefined, siteUrl: string | undefined) {
  if (enabled !== "true" || !siteUrl) return false;
  try {
    const url = new URL(siteUrl);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch { return false; }
}

const applicationIssues = [
  ["application_unavailable", "Application could not be confirmed as saved"],
  ["invitation_required", "Begin from the enrollment form"],
  ["security_check", "Application security check needed"],
  ["certificate_required", "Certificate missing"],
  ["certificate_invalid", "Certificate file needs changing"],
  ["application_details", "Training details need completing"],
  ["eligibility_review", "Personal conversation about training needed"],
  ["already_submitted", "Earlier submission or enrollment step found"],
] as const;

const paymentIssues = [
  ["enrollment_unavailable", "Master payments unavailable"],
  ["bridge_unavailable", "Bridge payments unavailable"],
  ["invitation_required", "Personal invitation needed"],
  ["security_check", "Payment security check needed"],
  ["quote_changed", "Tuition needs reviewing again"],
  ["payment_unavailable", "Master payment page could not be opened"],
  ["bridge_payment_unavailable", "Bridge payment page could not be opened"],
] as const;

const sectionClass = "rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10";
const linkClass = "inline-flex min-h-12 items-center font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-text)]";

export default function ReikiMasterScreenReviewPage() {
  if (process.env.VERCEL || process.env.VERCEL_ENV || !isLocalReikiMasterReviewAllowed(process.env.REIKI_MASTER_REVIEW_PREVIEW, process.env.NEXT_PUBLIC_SITE_URL)) notFound();

  return <PageShell eyebrow="Private preview for Kate" title="The supporting screens, too." description="Review the help pages, account entry screens and payment card wording that sit around the main enrollment journey.">
    <aside role="note" className={styles.routeNotice}>
      <strong className="block">Local review only. This catalog does not submit anything.</strong>
      <p className="mt-3">The links below open actual pages. Their forms retain their normal behavior, so please review without submitting, signing in or changing a password. Only the payment card examples on this page have disabled buttons.</p>
      <p className="mt-3">Seeing a page or a sample state does not verify Stripe, email delivery, certificate storage or account setup. Those connected services still need their controlled end-to-end check before launch.</p>
      <Link href="/reiki-master-program/review" className={`${styles.catalogLink} ${linkClass} mt-3`}>Return to the main journey and email review</Link>
    </aside>

    <section className={`${styles.catalogSection} ${sectionClass}`} aria-labelledby="application-help-heading">
      <p className={styles.kicker}>Actual pages</p>
      <h2 id="application-help-heading" className="display-section-title mt-3">Certificate and application help.</h2>
      <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">Each link displays the real help page for that issue. Opening it does not upload a certificate, create an application or confirm that the issue occurred.</p>
      <ul className="mt-5 grid gap-x-8 sm:grid-cols-2">
        {applicationIssues.map(([issue, label]) => <li key={issue}><Link className={`${styles.catalogLink} ${linkClass}`} href={`/reiki-master-program/application-help?issue=${issue}`}>{label}</Link></li>)}
      </ul>
    </section>

    <section className={`${styles.catalogSection} ${sectionClass}`} aria-labelledby="payment-help-heading">
      <p className={styles.kicker}>Actual pages</p>
      <h2 id="payment-help-heading" className="display-section-title mt-3">Payment help and Bridge return.</h2>
      <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">These pages explain a next step without claiming that a charge, reservation or registration has completed.</p>
      <ul className="mt-5 grid gap-x-8 sm:grid-cols-2">
        {paymentIssues.map(([issue, label]) => <li key={issue}><Link className={`${styles.catalogLink} ${linkClass}`} href={`/reiki-master-program/payment-help?issue=${issue}`}>{label}</Link></li>)}
        <li><Link className={`${styles.catalogLink} ${linkClass}`} href="/reiki-master-program/bridge-status">Bridge payment return and confirmation guidance</Link></li>
      </ul>
    </section>

    <section className={`${styles.catalogSection} ${sectionClass}`} aria-labelledby="portal-entry-heading">
      <p className={styles.kicker}>Actual pages, no setup token supplied</p>
      <h2 id="portal-entry-heading" className="display-section-title mt-3">Entering the student portal.</h2>
      <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">No one-time link is invented here. The password and login pages may depend on the configured authentication service or your existing session. Review their wording without sending a link or changing an account.</p>
      <ul className="mt-5 grid gap-x-8 sm:grid-cols-2">
        <li><Link href="/portal-setup" className={`${styles.catalogLink} ${linkClass}`}>Portal setup without a token</Link></li>
        <li><Link href="/portal-setup?status=expired" className={`${styles.catalogLink} ${linkClass}`}>Expired or already-used setup link</Link></li>
        <li><Link href="/reiki-master-program/review/password" className={`${styles.catalogLink} ${linkClass}`}>Disabled preview of creating a portal password</Link></li>
        <li><Link href="/forgot-password" className={`${styles.catalogLink} ${linkClass}`}>Request a fresh password link (requires configured authentication)</Link></li>
        <li><Link href="/login" className={`${styles.catalogLink} ${linkClass}`}>Portal login (requires configured authentication)</Link></li>
        <li><Link href="/reiki-master-program/review/student-home" className={`${styles.catalogLink} ${linkClass}`}>Local preview of the actual Master student home</Link></li>
      </ul>
    </section>

    <section aria-labelledby="card-preview-heading" className="space-y-6">
      <div className={`${styles.catalogSection} ${sectionClass}`}>
        <p className={styles.kicker}>Shared display components, disabled previews</p>
        <h2 id="card-preview-heading" className="display-section-title mt-3">Payment card options.</h2>
        <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">These use the same display component as the protected payment page. No payment account is loaded. The examples cover opening Stripe, applying a saved card and an account without an online card update.</p>
      </div>
      <ReikiMasterPaymentCard preview headingLevel={3} />
      <ReikiMasterPaymentCard preview stage="apply" headingLevel={3} />
      <ReikiMasterPaymentCard preview available={false} headingLevel={3} />
    </section>

    <section className={`${styles.catalogSection} ${sectionClass}`} aria-labelledby="connected-review-heading">
      <p className={styles.kicker}>Not yet reviewable as a connected result</p>
      <h2 id="connected-review-heading" className="display-section-title mt-3">States that need a controlled test.</h2>
      <p className="mt-4 max-w-[45rem] leading-relaxed text-[var(--color-muted)]">These states are not represented as completed actions in this catalog. They require a saved submission, a valid one-time link or an authenticated test account with the matching records.</p>
      <ul className="mt-5 list-disc space-y-4 pl-6 leading-relaxed">
        <li>Question received and server error messages after submitting a question. The <Link className="font-bold underline underline-offset-4" href="/reiki-master-program/questions">actual question form</Link> is available for visual review. Submission outcomes still need a controlled test.</li>
        <li>The actual <Link className="font-bold underline underline-offset-4" href="/create-password">create-password page</Link>, successful password setup, recovery email delivery and the valid one-time setup-link screen require configured authentication. No real or invented token is included.</li>
        <li>Card applied, unchanged card and unsuccessful update notices on the <Link className="font-bold underline underline-offset-4" href="/account/reiki-master-payments">protected payment account page</Link>. The disabled examples above do not assert an update result.</li>
        <li>The <Link className="font-bold underline underline-offset-4" href="/library/reiki-master-bridge">protected optional Bridge student space</Link>. It requires a signed-in account with its separate Bridge access. This catalog does not bypass that requirement.</li>
        <li>Stripe-hosted checkout and card entry, the inbox copy of transactional emails and actual course access after payment. Local screen review does not verify those integrations.</li>
      </ul>
    </section>
  </PageShell>;
}
