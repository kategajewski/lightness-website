import "server-only";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess, hasActiveAccess } from "@/lib/member-access";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { assertReikiMasterLocalTestRecipient } from "@/lib/reiki-master-local-test";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type ReikiMasterStudentBonus = "group_bridge" | "private_30_minutes";

/** Read a confirmed bonus for the signed-in student without allocating one. */
export async function loadReikiMasterStudentBonus(): Promise<ReikiMasterStudentBonus | null> {
  if (!integrations.supabase) return null;
  try {
    const { user, accessRows } = await getCurrentUserWithAccess();
    if (!user?.email || !hasActiveAccess(accessRows, "reiki-master-mentorship")) return null;
    const email = user.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    assertReikiMasterLocalTestRecipient(email);
    const { data, error } = await createSupabaseAdminClient()
      .from("reiki_master_enrollments")
      .select("cohort_id,student_email,bonus_kind,manual_review_required")
      .eq("cohort_id", REIKI_MASTER_COHORT_ID)
      .eq("student_email", email)
      .eq("manual_review_required", false)
      .maybeSingle();
    if (error || !data || data.cohort_id !== REIKI_MASTER_COHORT_ID || data.student_email !== email || data.manual_review_required !== false) return null;
    return data.bonus_kind === "group_bridge" || data.bonus_kind === "private_30_minutes" ? data.bonus_kind : null;
  } catch {
    // A bonus lookup must not prevent access or invent an entitlement.
    return null;
  }
}
