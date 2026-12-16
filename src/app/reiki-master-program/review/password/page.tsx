import Link from "next/link";
import { notFound } from "next/navigation";
import { ResetPasswordForm } from "@/app/reset-password/reset-password-form";
import { PageShell } from "@/components/page-shell";
import styles from "@/components/reiki-master-review.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Private Reiki Rising Password Screen Review",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

function isLocalReikiMasterReviewAllowed(enabled: string | undefined, siteUrl: string | undefined) {
  if (enabled !== "true" || !siteUrl) return false;
  try {
    const url = new URL(siteUrl);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch { return false; }
}

export default function ReikiMasterPasswordReviewPage() {
  if (process.env.VERCEL || process.env.VERCEL_ENV || !isLocalReikiMasterReviewAllowed(process.env.REIKI_MASTER_REVIEW_PREVIEW, process.env.NEXT_PUBLIC_SITE_URL)) notFound();
  return (
    <PageShell
      eyebrow="Portal Setup"
      title="Create your password for the student portal."
      description="Use the setup link from your welcome email to choose your password and enter your protected Reiki Rising course space."
    >
      <Link href="/reiki-master-program/review/screens" className={styles.routeBackLink}>Back to more screens and responses</Link>
      <section className={styles.passwordShell}>
        <div>
          <span className={styles.kicker}>
            Student Access
          </span>
          <h2 className="display-section-title">
            Choose a password for your Lightness portal.
          </h2>
          <p className="mt-4 max-w-[36rem] text-[var(--color-muted)]">
            Once your password is created, use your email and password to return
            to your Reiki Rising materials anytime.
          </p>
          <p className="mt-4 max-w-[36rem] text-[var(--color-muted)]">
            If this setup link has already been opened or has expired, use
            Forgot Password from the login page to send yourself a fresh link.
          </p>
          <div className="mt-6">
            <Link href="/login" className={styles.routeBackLink}>
              Back to login
            </Link>
          </div>
        </div>

        <ResetPasswordForm mode="setup" preview />
      </section>
    </PageShell>
  );
}
