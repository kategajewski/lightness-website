import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess, hasActiveAccess } from "@/lib/member-access";

export const dynamic = "force-dynamic";
export const metadata = { title: "Holy Fire III Bridge Training Student Space", robots: { index: false, follow: false } };

export default async function MasterBridgeLibraryPage() {
  if (!integrations.supabase) redirect("/reiki-master-program");
  const { user, accessRows } = await getCurrentUserWithAccess();
  if (!user) redirect("/login");
  if (!hasActiveAccess(accessRows, "reiki-master-bridge")) redirect("/account");
  return <PageShell eyebrow="Your Bridge preparation" title="A bridge into Holy Fire III." description="Your space for the optional Holy Fire III Bridge Training you chose. Bridge Training is not required for Master Program enrollment or certification."><section className="rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 sm:p-10"><h2 className="display-section-title">Your training and preparation.</h2><p className="mt-4 leading-relaxed">The live group training is January 19, 2027 from 7–9 PM ET. Your specific registration may be for the group, a reviewed private appointment or recorded education with approved Placement arrangements. Follow the option confirmed in your registration email.</p><p className="mt-4 leading-relaxed">Eligible educational recording access begins January 20. Released resources and session instructions will be added here when ready. No video has been released in this space yet.</p><p className="mt-4 leading-relaxed">For your chosen Bridge Training, complete its preparation and Level I &amp; II Placements by January 25. An educational recording alone does not complete these Placement requirements. Kate will confirm your approved arrangements.</p><p className="mt-4 leading-relaxed">Bridge access is separate from the Master Program. Certification and admission are reviewed separately.</p><div className="mt-6 flex flex-wrap gap-3"><Link className="button-pill" href="/account">Back to Your Account</Link><Link className="button-pill button-pill-secondary" href="/contact?subject=Holy%20Fire%20Bridge%20preparation">Ask Kate a Question</Link></div></section></PageShell>;
}
