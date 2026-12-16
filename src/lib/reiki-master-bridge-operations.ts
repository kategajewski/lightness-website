// Separate owner operations remain staged. Test readiness never enables live operations.
import { isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";
export const REIKI_MASTER_BRIDGE_OPERATIONS_REVIEW = {
  workflowApproved: false,
  liveOperationsApproved: false,
} as const;

export function isReikiMasterBridgeOperationsApproved(live: boolean | null) {
  return (live === false && isReikiMasterLocalTestApproved()) || Boolean(REIKI_MASTER_BRIDGE_OPERATIONS_REVIEW.workflowApproved && live !== null &&
    (!live || REIKI_MASTER_BRIDGE_OPERATIONS_REVIEW.liveOperationsApproved));
}

export type ReikiMasterBridgeOperationsMode = "test" | "live";
export type ReikiMasterBridgeArrangementInput = {
  reviewId: string;
  option: "private" | "recorded";
  status: "pending" | "approved" | "withdrawn" | "delete";
  appointmentStartsAt?: string;
  preparationCompleteBy: string;
  note: string;
  placementGuidelinesChecked: boolean;
};
