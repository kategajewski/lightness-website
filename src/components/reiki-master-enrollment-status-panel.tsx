import Link from "next/link";

export const reikiMasterEnrollmentStatusCopy = {
  title: "We’re checking your enrollment.",
  description: "Your confirmation and next steps will arrive by email after your payment and enrollment have been verified.",
};

export function ReikiMasterEnrollmentStatusPanel() {
  return <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
    <h2 className="display-section-title">Please check your email before trying again.</h2>
    <p className="mt-4 leading-relaxed text-[var(--color-muted)]">If a payment was made and you have not received your confirmation, contact Kate so she can check its status. A second purchase may create a duplicate charge.</p>
    <div className="mt-6 flex flex-wrap gap-3"><Link href="/account" className="button-pill">Open Your Account</Link><Link href="/contact?subject=Reiki%20Rising%20enrollment%20status" className="button-pill button-pill-secondary">Contact Kate</Link></div>
  </section>;
}
