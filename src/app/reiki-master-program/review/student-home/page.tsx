import { notFound } from "next/navigation";
import Link from "next/link";
import styles from "@/components/reiki-master-review.module.css";
import { ReikiMasterStudentHome } from "@/components/reiki-master-student-home";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Private Reiki Rising Student Home Review",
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

export default function ReikiMasterStudentHomeReviewPage() {
  if (process.env.VERCEL || process.env.VERCEL_ENV || !isLocalReikiMasterReviewAllowed(process.env.REIKI_MASTER_REVIEW_PREVIEW, process.env.NEXT_PUBLIC_SITE_URL)) notFound();
  return <>
    <aside className={styles.studentHomeNotice} role="note">
      <strong className="block">Private review of the actual student home.</strong>
      <p className="mt-2 text-sm">This is the same course home enrolled students will see. This local preview does not sign you in, grant access, release lessons or issue a certificate. Links retain their normal sign-in requirements.</p>
      <Link href="/reiki-master-program/review" className={styles.routeBackLink}>Return to the full journey review</Link>
    </aside>
    <ReikiMasterStudentHome />
  </>;
}
