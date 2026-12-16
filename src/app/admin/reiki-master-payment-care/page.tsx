import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";
import { isReikiMasterPaymentCareApproved } from "@/lib/reiki-master-payment-care";
import { listReikiMasterPaymentReviewQueue } from "@/lib/reiki-master-payment-care-server";
import { saveReikiMasterPaymentArrangement } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Master Payment Care | Admin", robots: { index: false, follow: false }, referrer: "same-origin" as const };

export default async function ReikiMasterPaymentCarePage() {
  if (!integrations.supabase) return <PageShell eyebrow="Administration" title="Master payment care." description="The staged review queue is unavailable until authentication and payment care have been configured."><Link href="/admin/reiki-master" className="button-pill self-start">Back to Master Enrollment</Link></PageShell>;
  const { user } = await getCurrentUserWithAccess();
  if (!user?.email || !isAdminEmail(user.email)) redirect("/login");
  const approved = isReikiMasterPaymentCareApproved();
  const rows = approved ? await listReikiMasterPaymentReviewQueue() : [];
  return <PageShell eyebrow="Administration" title="Master payment care." description="Review unresolved payment issues and uncertain reminder deliveries. Access changes remain Kate’s manual decision.">
    {!approved && <p role="status" className="rounded-[22px] border border-[var(--color-line)] p-5">Payment care is staged for review. Nothing is sent, suspended or changed while activation is closed.</p>}
    <p className="max-w-[48rem] leading-relaxed text-[var(--color-muted)]">The proposed seven-calendar-day review queue adds no late fees and never uses an agreed tuition balance to prevent certification. Confirm uncertain email delivery with the provider before contacting the student again. Telegram, live attendance and private bookings require manual review.</p>
    {approved && rows.length === 0 && <p>No payment issues currently require review.</p>}
    {rows.map((raw, index) => {
      const row = raw as Record<string, unknown>; const email = String(row.student_email ?? "");
      return <article key={String(row.invoice_id)} className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6">
        <h2 className="text-xl font-bold">{email}</h2><p className="mt-3">{row.action === "notification_delivery_needs_review" ? "Reminder delivery needs review. Avoid an automatic resend." : "The proposed grace date has passed. Review the student’s circumstances before any access change."}</p>
        <p className="mt-3 text-sm text-[var(--color-muted)]">Invoice {String(row.invoice_id)} · Grace through {String(row.grace_through_date ?? "Requires review")}</p>
        <form action={saveReikiMasterPaymentArrangement} className="mt-5 space-y-4">
          <input type="hidden" name="enrollmentId" value={String(row.enrollment_id)} />
          <label className="flex items-start gap-3"><input type="checkbox" name="approved" value="yes" required className="mt-1 h-5 w-5" /><span>I have approved an alternative payment arrangement for this student. This suppresses payment-care escalation.</span></label>
          <label htmlFor={`arrangement-note-${index}`} className="block">Private review note</label><textarea id={`arrangement-note-${index}`} name="note" maxLength={500} rows={3} className="w-full rounded-xl border border-[var(--color-line)] p-3" />
          <button type="submit" className="button-pill">Approve Alternative Arrangement</button>
        </form>
      </article>;
    })}
    <Link href="/admin/reiki-master" className="button-pill self-start">Back to Master Enrollment</Link>
  </PageShell>;
}
