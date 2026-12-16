import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReikiMasterStudentHome } from "@/components/reiki-master-student-home";
import { integrations } from "@/lib/env";
import { loadReikiMasterStudentBonus } from "@/lib/reiki-master-student-bonus-server";
import {
  getCurrentUserWithAccess,
  hasActiveAccess,
} from "@/lib/member-access";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reiki Rising | Usui / Holy Fire® III Reiki Master Teacher Program Student Portal",
  robots: { index: false, follow: false },
};

export default async function ReikiMasterMentorshipLibraryPage() {
  if (!integrations.supabase) {
    redirect("/reiki-master-program#enrollment");
  }

  const { user, accessRows } = await getCurrentUserWithAccess();

  if (!user) {
    redirect("/login?error=Please%20sign%20in%20to%20open%20your%20course.");
  }

  // This program has its own entitlement. Earlier Reiki cohorts do not grant access.
  if (!hasActiveAccess(accessRows, "reiki-master-mentorship")) {
    redirect("/account");
  }

  const enrollmentBonus = await loadReikiMasterStudentBonus();
  return <ReikiMasterStudentHome enrollmentBonus={enrollmentBonus} />;
}
