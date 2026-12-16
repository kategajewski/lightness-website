import { notFound } from "next/navigation";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { ReikiMasterAdminReviewForm } from "@/components/reiki-master-admin-review-form";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isReikiMasterAdmissionApproved } from "@/lib/reiki-master-admission";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { REIKI_MASTER_INTEREST_TYPE } from "@/lib/reiki-master-interest";
import { formatReikiMasterMoney } from "@/lib/reiki-master-program";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reiki Rising Master Enrollment Review", robots: { index: false, follow: false }, referrer: "same-origin" as const };

export default async function MasterEnrollmentAdminPage() {
  if (!integrations.supabase) notFound();
  const { user } = await getCurrentUserWithAccess();
  if (!user?.email || !isAdminEmail(user.email)) notFound();
  const db = createSupabaseAdminClient();
  const [{ data: applications, error: applicationError }, { data: reviews, error: reviewError }, { data: enrollments, error: enrollmentError }, { data: certificateApplications, error: certificateError }] = await Promise.all([
    db.from("contact_inquiries").select("id,name,email,message").eq("inquiry_type", REIKI_MASTER_INTEREST_TYPE).order("created_at", { ascending: false }).limit(100),
    db.from("reiki_master_enrollment_reviews").select("id,student_name,student_email,admission_method,certificate_application_id").eq("cohort_id", REIKI_MASTER_COHORT_ID).order("created_at", { ascending: false }).limit(100),
    db.from("reiki_master_enrollments").select("id,eligibility_review_id,student_email,enrollment_number,checkout_session_id,stripe_livemode,payment_option,total_tuition_cents,initial_paid_cents,bonus_kind,manual_review_required,confirmed_at").eq("cohort_id", REIKI_MASTER_COHORT_ID).order("confirmed_at", { ascending: false }).limit(100),
    db.from("reiki_master_certificate_applications").select("id,student_name,student_email,reiki_level,teacher_lineage,reiki2_completed_date,holy_fire_placements,created_at,review_id").eq("cohort_id", REIKI_MASTER_COHORT_ID).order("created_at", { ascending: false }).limit(100),
  ]);
  let fulfillmentRows: Record<string, unknown>[] = [];
  let fulfillmentUnavailable = false;
  if (!enrollmentError && enrollments?.length) {
    const { data, error } = await db.from("reiki_master_fulfillment").select("enrollment_id,delivery_status,lease_until,attempts,completed_at,last_error_code,updated_at").in("enrollment_id", enrollments.map((row) => row.id));
    fulfillmentRows = data || [];
    fulfillmentUnavailable = Boolean(error);
  }
  // eslint-disable-next-line react-hooks/purity -- This dynamic server page checks lease expiry once per authenticated request.
  const now = Date.now();
  const readableTime = (value: unknown) => {
    const date = new Date(String(value || ""));
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }).format(date) + " ET" : "Not recorded";
  };
  const statusLabels: Record<string, string> = { pending: "Welcome and account setup pending", processing: "Welcome and account setup processing", completed: "Welcome and account setup recorded complete", manual_review: "Manual delivery review required" };
  const knownErrorCodes = ["expired_delivery_lease", "delivery_outcome_requires_review", "portal_setup_requires_review"];
  return <PageShell eyebrow="Private enrollment review" title="Welcome the next Reiki Rising cohort." description="Review training and Placement history, then prepare a personal enrollment invitation. No invitation reserves a place or sends an email automatically.">
    <div className="flex flex-wrap gap-3"><Link href="/admin/reiki-master-bridge" className="button-pill button-pill-secondary">Bridge Arrangements and Purchases</Link><Link href="/admin/reiki-master-payment-care" className="button-pill button-pill-secondary">Tuition Payment Care</Link></div>
    {(applicationError || reviewError) && <p role="alert" className="rounded-[22px] bg-[var(--color-rose-soft)] p-5">Some enrollment records could not be loaded. Review the database setup before preparing invitations.</p>}
    <section aria-labelledby="master-certificate-applications" className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
      <h2 id="master-certificate-applications" className="display-section-title">Certificate uploads and training details.</h2>
      <p className="mt-4 max-w-[48rem] leading-relaxed text-[var(--color-muted)]">The latest 100 certificate submissions are listed here, including students who have not paid. These are student-provided documents and training answers. An upload or download does not verify a certificate, reserve a seat or confirm paid enrollment.</p>
      {certificateError ? <p role="alert" className="mt-5 rounded-[20px] bg-[var(--color-rose-soft)] p-4">Certificate applications could not be loaded. Check private storage and the enrollment database setup before reviewing documents.</p> : !certificateApplications?.length ? <p className="mt-5">No certificate submissions are available for this cohort.</p> : <div className="mt-6 space-y-5">{certificateApplications.map((application) => <article key={application.id} className="rounded-[22px] border border-[var(--color-line)] p-5">
        <h3 className="text-lg font-bold">{application.student_name}</h3><p className="mt-2 break-words text-sm">{application.student_email}</p>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2"><div><dt className="font-bold">Student-reported Reiki level</dt><dd>{application.reiki_level === "master" ? "Reiki Master" : "Reiki II"}</dd></div><div><dt className="font-bold">Reiki II completion date</dt><dd>{application.reiki2_completed_date}</dd></div><div className="sm:col-span-2"><dt className="font-bold">Teacher and lineage provided</dt><dd className="whitespace-pre-wrap break-words">{application.teacher_lineage}</dd></div><div><dt className="font-bold">Holy Fire I &amp; II Placement history</dt><dd>{application.holy_fire_placements === "already_received" ? "Student indicates Placements already received" : "Student indicates Placements not previously received"}</dd></div><div><dt className="font-bold">Submission received</dt><dd>{readableTime(application.created_at)}</dd></div></dl>
        <a className="button-pill button-pill-secondary mt-5" href={`/api/reiki-master/certificates/${application.id}`} download referrerPolicy="no-referrer">Download Private Certificate</a>
      </article>)}</div>}
    </section>
    <section aria-labelledby="master-enrollment-status" className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10">
      <h2 id="master-enrollment-status" className="display-section-title">Recorded enrollments and welcome delivery.</h2>
      <p className="mt-4 max-w-[48rem] leading-relaxed text-[var(--color-muted)]">This read-only view shows initial payment confirmations recorded for this cohort and the status of account setup and welcome delivery. Check Stripe for the current payment or refund status. Test and live records are labeled separately.</p>
      {(enrollmentError || fulfillmentUnavailable) && <p role="alert" className="mt-5 rounded-[20px] bg-[var(--color-rose-soft)] p-4">Enrollment or welcome delivery records could not be loaded. This page cannot confirm their current status. No records have been changed.</p>}
      {!enrollmentError && !enrollments?.length && <p className="mt-5">No confirmed enrollment records are available for this cohort.</p>}
      <div className="mt-6 space-y-5">{(enrollmentError ? [] : enrollments || []).map((enrollment) => {
        const admissionReview = reviews?.find((row) => row.id === enrollment.eligibility_review_id);
        const selfEnrollment = admissionReview?.admission_method === "certificate_self_enrollment";
        const delivery = fulfillmentRows.find((row) => row.enrollment_id === enrollment.id);
        const status = String(delivery?.delivery_status || "");
        const leaseUntil = Date.parse(String(delivery?.lease_until || ""));
        const expiredProcessing = status === "processing" && (!Number.isFinite(leaseUntil) || leaseUntil <= now);
        const attention = Boolean(enrollment.manual_review_required || status === "manual_review" || expiredProcessing);
        const rawError = String(delivery?.last_error_code || "");
        const errorCode = knownErrorCodes.includes(rawError) ? rawError : rawError ? "Unrecognized code; inspect the private record with developer support" : "None recorded";
        return <article key={String(enrollment.id)} className={`rounded-[22px] border p-5 ${attention ? "border-[var(--color-text)] bg-[var(--color-rose-soft)]" : "border-[var(--color-line)]"}`}>
          <h3 className="text-lg font-bold">{enrollment.student_email}</h3>
          <p className="mt-2 text-sm font-bold">{enrollment.stripe_livemode ? "Live payment record" : "Test payment record"} · Enrollment {enrollment.enrollment_number}</p>
          <p className="mt-3 leading-relaxed">{expiredProcessing ? "Processing timing needs review. Its deadline is missing or expired. Review before any new welcome or account setup attempt." : fulfillmentUnavailable ? "Delivery status unavailable" : statusLabels[status] || "No delivery record found. Review before attempting account setup."}</p>
          {enrollment.manual_review_required && <p className="mt-3 font-bold">A separate payment or identity review is flagged for this enrollment.</p>}
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <div><dt className="font-bold">Enrollment route</dt><dd>{selfEnrollment ? "Certificate upload and student training attestation" : admissionReview?.admission_method === "owner_review" ? "Owner-reviewed invitation" : "Enrollment route unavailable; inspect the private review record"}</dd></div>
            {selfEnrollment && <div><dt className="font-bold">Certificate application reference</dt><dd className="break-all">{admissionReview.certificate_application_id || "Unavailable"}</dd></div>}
            <div><dt className="font-bold">Initial payment recorded</dt><dd>{formatReikiMasterMoney(enrollment.initial_paid_cents)}</dd></div>
            <div><dt className="font-bold">Full agreed tuition</dt><dd>{formatReikiMasterMoney(enrollment.total_tuition_cents)} · {enrollment.payment_option === "full" ? "Paid in full option" : enrollment.payment_option}</dd></div>
            <div><dt className="font-bold">Enrollment confirmed</dt><dd>{readableTime(enrollment.confirmed_at)}</dd></div>
            <div><dt className="font-bold">Delivery last updated</dt><dd>{readableTime(delivery?.updated_at)}</dd></div>
            <div><dt className="font-bold">Completion recorded</dt><dd>{readableTime(delivery?.completed_at)}</dd></div>
            <div><dt className="font-bold">Delivery error code</dt><dd className="break-words">{errorCode}</dd></div>
            <div className="sm:col-span-2"><dt className="font-bold">Stripe Checkout reference</dt><dd className="break-all">{enrollment.checkout_session_id}</dd></div>
          </dl>
        </article>;
      })}</div>
      <details className="mt-6 rounded-[20px] border border-[var(--color-line)] p-5"><summary className="cursor-pointer py-2 font-bold">What to do when delivery needs review</summary>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-relaxed text-[var(--color-muted)]"><li>Find the Checkout reference in the correct Stripe test or live environment. Confirm the actual payment and any refund before changing enrollment or asking the student to pay again.</li><li>Check email delivery records for the student&apos;s address and recorded delivery time. A timeout may still have delivered a welcome message. Check the account&apos;s existing course access too.</li><li>Contact developer support with the enrollment and Checkout references before a fresh account setup or welcome attempt. A new setup link may invalidate an earlier link, so do not trigger another send until the outcome has been reconciled.</li></ol>
        <p className="mt-4 text-sm leading-relaxed">This panel cannot retry a delivery, send an email, reset an account, issue a refund or change access. Automatic recovery is not promised.</p>
      </details>
    </section>
    <section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10"><ReikiMasterAdminReviewForm applications={(applications || []).map((row) => ({ id: String(row.id), name: String(row.name || "Student"), email: String(row.email || ""), message: String(row.message || "") }))} reviewedStudents={(reviews || []).map((row) => ({ id: String(row.id), name: String(row.student_name || ""), email: String(row.student_email || "") }))} enabled={isReikiMasterAdmissionApproved() && !applicationError && !reviewError} /></section>
  </PageShell>;
}
