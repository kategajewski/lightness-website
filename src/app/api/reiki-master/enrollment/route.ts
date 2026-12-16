import { NextResponse } from "next/server";
import { getReikiMasterEnrollmentState } from "@/lib/reiki-master-enrollment";

export async function POST() {
  // This is not an enrollment/bonus claim endpoint. No browser-provided paid,
  // eligibility, price or capacity fields are parsed or trusted.
  const state = getReikiMasterEnrollmentState();
  return NextResponse.json({
    code: "enrollment_not_open",
    message: "Checkout is inactive while final payment terms and enrollment policies are reviewed.",
    phase: state.phase,
  }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
