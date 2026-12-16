"use server";
import { redirect } from "next/navigation";
import { createReikiMasterPaymentMethodSession, completeReikiMasterPaymentMethodUpdate } from "@/lib/reiki-master-payment-portal-server";

export async function openReikiMasterPaymentUpdate() {
  let destination = "/account/reiki-master-payments?status=unavailable";
  try {
    const result = await createReikiMasterPaymentMethodSession();
    if (result.status === "ready") destination = result.url;
  } catch { /* Show a helpful local fallback without logging account details. */ }
  redirect(destination);
}

export async function applyReikiMasterPaymentUpdate(formData: FormData) {
  let destination = "/account/reiki-master-payments?status=unavailable";
  const updateId = String(formData.get("updateId") ?? "");
  try {
    const result = await completeReikiMasterPaymentMethodUpdate(updateId);
    if (["updated", "already_updated", "unchanged"].includes(result.status)) destination = `/account/reiki-master-payments?updated=${encodeURIComponent(updateId)}${result.status === "unchanged" ? "&status=unchanged" : ""}`;
  } catch { /* The student can contact Kate if provider reconciliation is needed. */ }
  redirect(destination);
}
