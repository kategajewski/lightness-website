import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { unstable_noStore as noStore } from "next/cache";
import { PageShell } from "@/components/page-shell";
import { ReikiMasterEnrollmentForm } from "@/components/reiki-master-enrollment-form";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { loadReikiMasterInvitation } from "@/lib/reiki-master-admission-server";
import { isReikiMasterAdmissionApproved } from "@/lib/reiki-master-admission";
import { getReikiMasterEnrollmentWindow } from "@/lib/reiki-master-program";
import { isReikiMasterPaymentCareApproved } from "@/lib/reiki-master-payment-care";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your Reiki Rising Enrollment Invitation", robots: { index: false, follow: false }, referrer: "same-origin" as const };

export default async function ReikiMasterInvitedEnrollmentPage({ params }: { params: Promise<{ token: string }> }) {
  noStore();
  const { token } = await params;
  const invitation = await loadReikiMasterInvitation(token);
  if (!invitation) notFound();
  const phase = getReikiMasterEnrollmentWindow();
  if (phase === "closed" || invitation.alreadyEnrolled) return <PageShell eyebrow="Reiki Rising" title={invitation.alreadyEnrolled ? "Your enrollment is already recorded." : "Enrollment for this cohort has closed."} description="Contact Kate if you need help with your existing enrollment or next steps."><p className="text-center">You can reach Kate at kate@bethelightness.com.</p></PageShell>;
  if (!invitation.certificateApplicationId) redirect("/reiki-master-program/inquire");
  return <PageShell eyebrow="Reiki Rising Master Teacher Program" title="Your next chapter begins here." description="Review your tuition, participation requirements and full agreement before choosing to enroll."><ReikiMasterEnrollmentForm invitationToken={token} email={invitation.email} name={invitation.name} admissionMethod={invitation.admissionMethod} bridgeRequirement={invitation.bridgeRequirement} phase={phase} requestId={randomUUID()} enabled={isReikiMasterAdmissionApproved()} installmentsAvailable={isReikiMasterPaymentCareApproved()} securityWidget={<TurnstileWidget action="reiki_master_checkout" />} /></PageShell>;
}
