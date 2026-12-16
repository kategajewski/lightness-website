import { notFound } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { ReikiMasterJourneyReview } from "@/components/reiki-master-review-journey";
import styles from "@/components/reiki-master-review.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Private Reiki Rising Journey Review",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

function isLocalReikiMasterReviewAllowed(enabled: string | undefined, siteUrl: string | undefined) {
  if (enabled !== "true" || !siteUrl) return false;
  try {
    const url = new URL(siteUrl);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch { return false; }
}

export default function ReikiMasterJourneyReviewPage() {
  if (process.env.VERCEL || process.env.VERCEL_ENV || !isLocalReikiMasterReviewAllowed(process.env.REIKI_MASTER_REVIEW_PREVIEW, process.env.NEXT_PUBLIC_SITE_URL)) notFound();
  return (
    <PageShell eyebrow="Private preview for Kate" title="The whole journey, together." description="Explore what a student would see, read and receive from their first application through enrollment and their welcome into Reiki Rising.">
      <div className={styles.routeNotice} role="note">
        <strong className="block">Review preview. Nothing is being purchased or sent.</strong>
        <p className="mt-2 text-sm">Alex and all enrollment details here are sample data. The screens and message wording are proposed for your review. This preview does not accept an agreement, reserve a seat, issue a certificate or change student access.</p>
      </div>
      <ReikiMasterJourneyReview />
    </PageShell>
  );
}
