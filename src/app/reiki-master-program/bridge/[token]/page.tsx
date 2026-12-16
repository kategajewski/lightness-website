import Link from "next/link";
import { notFound } from "next/navigation";
import { unstable_noStore as noStore } from "next/cache";
import { PageShell } from "@/components/page-shell";
import { FormSecurityFields } from "@/components/form-security-fields";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { ReikiMasterBridgePurchaseForm } from "@/components/reiki-master-bridge-purchase-form";
import { loadReikiMasterBridgeContext } from "@/lib/reiki-master-bridge-server";
import { isReikiMasterBridgeApproved, quoteReikiMasterBridge } from "@/lib/reiki-master-bridge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your Optional Holy Fire III Bridge Training", robots: { index: false, follow: false }, referrer: "same-origin" as const };

export default async function InvitedBridgePage({ params }: { params: Promise<{ token: string }> }) {
  noStore();
  if (!isReikiMasterBridgeApproved()) notFound();
  const { token } = await params;
  const context = await loadReikiMasterBridgeContext(token, "group");
  if (!context) notFound();
  if (context.bridgeRequirement === "already_qualified") return <PageShell eyebrow="Reiki Rising" title="Your Holy Fire training is already in place." description="Your enrollment details indicate prior Holy Fire III Level I & II Placements. Bridge Training is optional, so no additional Bridge purchase is needed for the Master Program."><p className="text-center">No Bridge purchase is needed.</p></PageShell>;
  const options = await Promise.all((["group", "private", "recorded"] as const).map(async (key) => {
    try {
      const optionContext = key === "group" ? context : await loadReikiMasterBridgeContext(token, key);
      if (!optionContext) return null;
      const quote = quoteReikiMasterBridge(key, optionContext);
      return quote.status === "required" ? { key, ...quote } : null;
    } catch { return null; }
  }));
  const available = options.filter((option) => option !== null);
  return <PageShell eyebrow="Holy Fire III Bridge Training" title="An optional bridge into Holy Fire III." description="If you would like additional Holy Fire III education and Level I & II Placements before the Master Program, review the available training options below. Taking Bridge Training is your choice and is not a Master enrollment or certification requirement.">
    <ReikiMasterBridgePurchaseForm invitationToken={token} options={available} securityFields={<FormSecurityFields />} securityWidget={<TurnstileWidget action="reiki_master_bridge" />} />
    <Link href="/reiki-master-program" className="button-pill button-pill-secondary self-start">Return to the Master Program</Link>
  </PageShell>;
}
