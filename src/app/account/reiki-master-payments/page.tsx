import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { ReikiMasterPaymentCard } from "@/components/reiki-master-payment-card";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { loadReikiMasterStudentPaymentAccount, loadReikiMasterPaymentUpdate } from "@/lib/reiki-master-payment-portal-server";
import { applyReikiMasterPaymentUpdate, openReikiMasterPaymentUpdate } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reiki Rising | Payment Card", robots: { index: false, follow: false }, referrer: "same-origin" as const };

export default async function ReikiMasterPaymentsPage({ searchParams }: { searchParams: Promise<{ updated?: string; status?: string }> }) {
  if (!integrations.supabase) return <PageShell eyebrow="Reiki Rising Master Teacher Program" title="Payment support." description="Please contact Kate if you need help with your agreed tuition schedule."><Link href="mailto:kate@bethelightness.com" className="button-pill self-start">Contact Kate</Link></PageShell>;
  const { user } = await getCurrentUserWithAccess();
  if (!user?.email) redirect("/login");
  const account = await loadReikiMasterStudentPaymentAccount();
  const { updated, status } = await searchParams;
  const update = updated ? await loadReikiMasterPaymentUpdate(updated) : null;
  const notice = update?.update.completed_at ? "Your updated card has been applied to your Master tuition plan. An overdue payment is confirmed only when it has been collected."
    : update && status === "unchanged" ? "No new payment card was found. You can open Stripe again or contact Kate for help."
    : status === "unavailable" ? "We could not complete that payment update. Please contact Kate before trying another payment." : undefined;
  return (
    <PageShell eyebrow="Reiki Rising Master Teacher Program" title="Your tuition payment card." description="Keep the payment card for your agreed Master tuition schedule up to date through Stripe.">
      {notice && <p role="status" className="rounded-[22px] border border-[var(--color-line)] bg-[var(--color-rose-soft)] p-5 leading-relaxed">{notice}</p>}
      <ReikiMasterPaymentCard available={Boolean(account)} stage={update && !update.update.completed_at ? "apply" : "open"} updateId={updated} action={update && !update.update.completed_at ? applyReikiMasterPaymentUpdate : openReikiMasterPaymentUpdate} />
      <div className="flex flex-wrap gap-3"><Link href="/account" className="button-pill">Back to My Account</Link><Link href="mailto:kate@bethelightness.com" className="button-pill button-pill-secondary">Ask Kate for Help</Link></div>
    </PageShell>
  );
}
