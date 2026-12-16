import { PageShell } from "@/components/page-shell";
import { ReikiMasterEnrollmentStatusPanel, reikiMasterEnrollmentStatusCopy } from "@/components/reiki-master-enrollment-status-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reiki Rising Enrollment Status", robots: { index: false, follow: false }, referrer: "same-origin" as const };

// A return URL is not proof of a successful payment. The verified webhook owns
// confirmation and access. This page never grants access or invokes email.
export default function ReikiMasterEnrollmentStatusPage() {
  return <PageShell eyebrow="Reiki Rising" {...reikiMasterEnrollmentStatusCopy}><ReikiMasterEnrollmentStatusPanel /></PageShell>;
}
