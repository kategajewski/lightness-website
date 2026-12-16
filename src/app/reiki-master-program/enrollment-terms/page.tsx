import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { reikiMasterEnrollmentTerms } from "@/lib/reiki-master-enrollment-terms";
import { reikiMasterCertificationScope } from "@/lib/reiki-master-program";
import { createPageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata = {
  ...createPageMetadata({
    title: "Reiki Rising Master Teacher | Proposed Enrollment Terms",
    description: "Private review draft of the proposed Reiki Rising Master Teacher Program enrollment terms.",
    path: "/reiki-master-program/enrollment-terms",
  }),
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default async function ReikiMasterEnrollmentTermsPage() {
  if (!integrations.supabase) notFound();
  const { user } = await getCurrentUserWithAccess();
  if (!user?.email || !isAdminEmail(user.email)) notFound();
  return (
    <PageShell eyebrow="Reiki Rising Master Teacher Program" title="Proposed enrollment terms." description="A review draft of the policies that would accompany enrollment. These terms have not been approved for publication or payment activation.">
      <div className="rounded-[22px] border border-[var(--color-line)] bg-[var(--color-rose-soft)] p-6 leading-relaxed" role="note">
        <p className="font-bold">For Kate&apos;s review. Checkout remains inactive.</p>
        <p className="mt-3">These proposed policies await Kate&apos;s final approval and review of any requirements that apply to the final enrollment and payment arrangements. Potential regulatory considerations remain conditional. No determination has been made that Be The Lightness Inc. requires private career school licensure.</p>
        <p className="mt-3">The proposed 14-day refund period may end earlier when services for that purchase begin. Separately purchased Bridge Training and Master tuition are handled independently. The final agreement must define enrollment and the start of services. No agreement is accepted on this page.</p>
      </div>

      <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
        <h2 className="display-section-title">The program and your certificate.</h2>
        <p className="mt-4 max-w-[48rem] leading-relaxed text-[var(--color-muted)]">{reikiMasterCertificationScope}</p>
      </section>

      {reikiMasterEnrollmentTerms.sections.map((section) => (
        <section key={section.title} className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
          <h2 className="display-section-title">{section.title}.</h2>
          {section.paragraphs.map((paragraph) => <p key={paragraph} className="mt-4 max-w-[48rem] leading-relaxed text-[var(--color-muted)]">{paragraph}</p>)}
        </section>
      ))}

      <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
        <h2 className="display-section-title">Before completing enrollment.</h2>
        <p className="mt-4 leading-relaxed text-[var(--color-muted)]">The final checkout must present the agreement and require students to acknowledge and agree to:</p>
        <ul className="mt-5 list-disc space-y-3 pl-5 leading-relaxed text-[var(--color-muted)]">{reikiMasterEnrollmentTerms.checkoutAcknowledgments.map((item) => <li key={item}>{item}</li>)}</ul>
        <p className="mt-5 leading-relaxed text-[var(--color-muted)]">{reikiMasterEnrollmentTerms.agreementCopy} Agreement acceptance, payment notifications and access-suspension workflows are not active in this preview.</p>
        <p className="mt-4 text-sm text-[var(--color-muted)]">Draft version: {reikiMasterEnrollmentTerms.version}.</p>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href="/reiki-master-program" className="button-pill">Back to the Program</Link>
        <Link href="/reiki-master-program/participation" className="button-pill button-pill-secondary">Participation and Course Access</Link>
      </div>
    </PageShell>
  );
}
