import { getReikiMasterEnrollmentWindow, reikiMasterProgram, reikiMasterTuitionProposal, splitReikiMasterTuition } from "@/lib/reiki-master-program";
import { isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";

export const REIKI_MASTER_COHORT_ID = "reiki-rising-master-2027-founding";

// Deliberate code-level release gate. Environment variables or a browser form
// cannot approve terms or activate payments. The database has a second gate.
export const REIKI_MASTER_CHECKOUT_REVIEW = {
  paymentTermsApproved: true,
  enrollmentPoliciesApproved: true,
  checkoutReservationWorkflowReady: true,
  checkoutEnabled: true,
} as const;

export type ReikiMasterPaymentOption = "full" | "plan-4" | "plan-6" | "plan-8";
export type ReikiMasterBridgeRequirement = "needs_bridge" | "already_qualified";
export type ReikiMasterPricePhase = "early_bird" | "regular" | "closed";

export function isReikiMasterCheckoutApproved() {
  if (typeof process !== "undefined" && process.env.REIKI_MASTER_LOCAL_TEST_MODE === "true" && !isReikiMasterLocalTestApproved()) return false;
  return isReikiMasterLocalTestApproved() || Boolean(REIKI_MASTER_CHECKOUT_REVIEW.paymentTermsApproved &&
    REIKI_MASTER_CHECKOUT_REVIEW.enrollmentPoliciesApproved &&
    REIKI_MASTER_CHECKOUT_REVIEW.checkoutReservationWorkflowReady &&
    REIKI_MASTER_CHECKOUT_REVIEW.checkoutEnabled);
}

export function getReikiMasterPricePhase(now = new Date()): ReikiMasterPricePhase {
  const time = now.getTime();
  if (!Number.isFinite(time)) throw new Error("Invalid enrollment clock");
  return getReikiMasterEnrollmentWindow(now);
}

export function quoteReikiMasterTuition(option: ReikiMasterPaymentOption, now = new Date()) {
  const phase = getReikiMasterPricePhase(now);
  if (phase === "closed") throw new Error("Master Teacher enrollment has closed");
  return quoteReikiMasterTuitionForPhase(option, phase);
}

// A retrieved Checkout's server-written metadata is used only to validate what
// was charged. The atomic database allocator separately checks its own clock.
export function quoteReikiMasterTuitionForPhase(option: ReikiMasterPaymentOption, phase: Exclude<ReikiMasterPricePhase, "closed">) {
  if (!["early_bird", "regular"].includes(phase)) throw new Error("Invalid tuition phase");
  if (!["full", "plan-4", "plan-6", "plan-8"].includes(option)) throw new Error("Invalid tuition option");
  const early = phase === "early_bird";
  const installmentCount = option === "full" ? 1 : Number(option.slice(5));
  const totalCents = installmentCount === 1
    ? early ? reikiMasterTuitionProposal.earlyBirdPaidInFullCents : reikiMasterTuitionProposal.regularPaidInFullCents
    : early ? reikiMasterTuitionProposal.earlyBirdInstallmentTotalCents : reikiMasterTuitionProposal.regularInstallmentTotalCents;
  const paymentsCents = installmentCount === 1 ? [totalCents] : splitReikiMasterTuition(totalCents, installmentCount);
  return { phase, option, currency: "usd" as const, totalCents, installmentCount, paymentsCents, initialPaymentCents: paymentsCents[0] };
}

export function getReikiMasterEnrollmentState(now = new Date(), confirmedCount: number | null = null) {
  if (confirmedCount !== null && (!Number.isSafeInteger(confirmedCount) || confirmedCount < 0)) throw new Error("Invalid enrollment count");
  const phase = getReikiMasterPricePhase(now);
  const atCapacity = confirmedCount !== null && confirmedCount >= reikiMasterProgram.maximumStudents;
  return {
    phase,
    checkoutApproved: isReikiMasterCheckoutApproved(),
    enrollmentOpen: isReikiMasterCheckoutApproved() && phase !== "closed" && confirmedCount !== null && !atCapacity,
    reason: phase === "closed" ? "deadline" : atCapacity ? "capacity" : !isReikiMasterCheckoutApproved() ? "approval_pending" : confirmedCount === null ? "capacity_unverified" : "available",
    maximumStudents: reikiMasterProgram.maximumStudents,
    remainingSeats: confirmedCount === null ? null : Math.max(0, reikiMasterProgram.maximumStudents - confirmedCount),
  };
}

export function getReikiMasterFoundingBonus(enrollmentNumber: number, bridgeRequirement: ReikiMasterBridgeRequirement) {
  if (!Number.isSafeInteger(enrollmentNumber) || enrollmentNumber < 1) throw new Error("Invalid enrollment number");
  if (!["needs_bridge", "already_qualified"].includes(bridgeRequirement)) throw new Error("Reviewed Holy Fire Placement history is required");
  const eligible = enrollmentNumber <= reikiMasterProgram.foundingBonusEnrollmentLimit;
  return {
    kind: !eligible ? "none" : bridgeRequirement === "needs_bridge" ? "group_bridge" : "private_30_minutes",
    bridgeValueCents: eligible && bridgeRequirement === "needs_bridge" ? reikiMasterTuitionProposal.bridgeGroupCents : null,
    additionalPrivateMinutes: eligible && bridgeRequirement === "already_qualified" ? reikiMasterProgram.additionalFoundingBonusSessionMinutes : 0,
    includedPersonalSessionMinutes: reikiMasterProgram.includedPersonalSessionMinutes,
  } as const;
}
