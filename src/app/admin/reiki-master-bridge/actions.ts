"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saveReikiMasterBridgeArrangement, reconcileExpiredReikiMasterBridgeCheckout, reopenReikiMasterBridgeOrder, reviewReikiMasterBridgeRefund } from "@/lib/reiki-master-bridge-operations-server";
import type { ReikiMasterBridgeArrangementInput, ReikiMasterBridgeOperationsMode } from "@/lib/reiki-master-bridge-operations";

function value(form: FormData, key: string) { const entry = form.get(key); return typeof entry === "string" ? entry : ""; }
async function complete(work: () => Promise<unknown>) {
  let notice = "saved";
  try { await work(); } catch { notice = "blocked"; }
  revalidatePath("/admin/reiki-master-bridge");
  redirect(`/admin/reiki-master-bridge?notice=${notice}`);
}
export async function saveBridgeArrangement(form: FormData) {
  await complete(() => saveReikiMasterBridgeArrangement(value(form, "mode") as ReikiMasterBridgeOperationsMode, { reviewId: value(form, "reviewId"), option: value(form, "option") as ReikiMasterBridgeArrangementInput["option"], status: value(form, "status") as ReikiMasterBridgeArrangementInput["status"], appointmentStartsAt: value(form, "appointmentStartsAt"), preparationCompleteBy: value(form, "preparationCompleteBy"), note: value(form, "note"), placementGuidelinesChecked: value(form, "placementGuidelinesChecked") === "yes" }));
}
export async function reconcileBridgeCheckout(form: FormData) {
  await complete(() => reconcileExpiredReikiMasterBridgeCheckout(value(form, "mode") as ReikiMasterBridgeOperationsMode, value(form, "orderId")));
}
export async function reopenBridgeCheckout(form: FormData) {
  await complete(() => reopenReikiMasterBridgeOrder(value(form, "mode") as ReikiMasterBridgeOperationsMode, value(form, "orderId")));
}
export async function inspectBridgeRefund(form: FormData) {
  await complete(() => reviewReikiMasterBridgeRefund(value(form, "mode") as ReikiMasterBridgeOperationsMode, { orderId: value(form, "orderId"), requestedAt: value(form, "requestedAt"), writtenRequest: value(form, "writtenRequest"), servicesBegun: value(form, "servicesBegun") as "yes" | "no" | "unknown" }));
}
