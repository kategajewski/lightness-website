import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { ResetPasswordForm } from "@/app/reset-password/reset-password-form";
import { assertReikiMasterLocalTestContext } from "@/lib/reiki-master-local-test";

export const dynamic = "force-dynamic";

export default function ResetPasswordPage() {
  try { assertReikiMasterLocalTestContext(); }
  catch {
    return <PageShell eyebrow="Student Portal" title="Password support." description="Password setup is unavailable right now. Please contact Kate for help with your student account."><Link href="mailto:kate@bethelightness.com" className="button-pill">Contact Kate</Link></PageShell>;
  }
  return (
    <PageShell
      eyebrow="Set New Password"
      title="Choose a new password for your member account."
      description="Open this page from your password reset email. Once you arrive here, you can set a fresh password and return to the member login."
    >
      <section className="grid gap-6 rounded-[28px] border border-[var(--color-line)] bg-[var(--color-cream)] p-8 shadow-[0_24px_80px_rgba(59,41,31,0.08)] lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <span className="mb-4 inline-block text-[0.72rem] font-bold uppercase tracking-[0.18em] text-[var(--color-muted)]">
            Reset Access
          </span>
          <h2 className="display-section-title">
            Create a new password and get back into your account.
          </h2>
          <p className="mt-4 max-w-[36rem] text-[var(--color-muted)]">
            If this page is opened from your recovery email link, you can
            update your password securely here.
          </p>
          <p className="mt-4 max-w-[36rem] text-[var(--color-muted)]">
            If you see an auth-session error here, request a fresh reset link and
            open the newest email.
          </p>
          <div className="mt-6">
            <Link href="/login" className="font-bold text-[var(--color-forest)]">
              Back to login
            </Link>
          </div>
        </div>

        <ResetPasswordForm />
      </section>
    </PageShell>
  );
}
