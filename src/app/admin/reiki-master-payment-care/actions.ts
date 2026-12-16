"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { approveReikiMasterPaymentArrangement } from "@/lib/reiki-master-payment-care-server";

export async function saveReikiMasterPaymentArrangement(form: FormData) {
  // The helper rechecks authenticated administrator access and the release gate.
  await approveReikiMasterPaymentArrangement({ enrollmentId: String(form.get("enrollmentId") ?? ""), approved: form.get("approved") === "yes", note: String(form.get("note") ?? "") });
  revalidatePath("/admin/reiki-master-payment-care");
  redirect("/admin/reiki-master-payment-care");
}
