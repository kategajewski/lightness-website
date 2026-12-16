import Link from "next/link";
import { PageShell } from "@/components/page-shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Holy Fire III Bridge Registration Status", robots: { index: false, follow: false }, referrer: "same-origin" as const };

export default function BridgeRegistrationStatusPage() {
  return <PageShell eyebrow="Holy Fire III Bridge Training" title="Check your Bridge confirmation." description="A return from the payment page does not by itself confirm your Bridge registration. Your verified confirmation and preparation instructions will arrive by email."><section className="rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6"><p className="leading-relaxed">Please check with Kate before making another purchase if you have already paid. Bridge Training is optional for Master Program enrollment and certification. Master tuition and separately purchased Bridge Training are handled independently. A Bridge registration does not grant Master certification or confirm Placement completion.</p><div className="mt-5 flex flex-wrap gap-3"><Link className="button-pill" href="/account">Open Your Account</Link><Link className="button-pill button-pill-secondary" href="/contact?subject=Bridge%20Training%20registration">Contact Kate</Link></div></section></PageShell>;
}
