// Kate's approved dates, capacity and founding cohort tuition.
// These values do not activate checkout, reserve seats or grant course access.
export const REIKI_MASTER_PROGRAM_NAME = "Reiki Rising: Usui / Holy Fire® III Reiki Master Teacher Program";

export const reikiMasterCertificationScope = "Advanced Reiki education for existing practitioners, with spiritual education, personal development and private Reiki lineage certification. The program does not award an academic degree or state occupational license.";

export const reikiMasterProgram = {
  timeZone: "America/New_York",
  maximumStudents: 12,
  durationWeeks: 18,
  liveSessionCount: 17,
  independentExchangeWeek: 14,
  independentExchangeStarts: "2027-04-29",
  independentExchangeEnds: "2027-05-05",
  earlyBirdDeadlineLabel: "January 10, 2027, at 11:59 PM ET",
  // Exclusive next-midnight boundary includes the entire 11:59 PM minute.
  earlyBirdEndsExclusive: "2027-01-11T05:00:00.000Z",
  regularTuitionBegins: "2027-01-11T05:00:00.000Z",
  liveBridgeRegistrationEnds: "2027-01-19T22:00:00.000Z",
  bridgeStarts: "2027-01-20T00:00:00.000Z",
  bridgeEnds: "2027-01-20T02:00:00.000Z",
  // No release/completion hour has been supplied for these dates.
  bridgeRecordingAvailableDate: "2027-01-20",
  bridgeCompletionDate: "2027-01-25",
  enrollmentDeadlineLabel: "January 27, 2027, at 11:59 PM ET",
  enrollmentEndsExclusive: "2027-01-28T05:00:00.000Z",
  firstModuleDate: "2027-01-28",
  firstLiveStarts: "2027-02-04T00:00:00.000Z",
  firstLiveEnds: "2027-02-04T01:00:00.000Z",
  finalLiveDate: "2027-06-02",
  lessonReleaseDay: "Thursday",
  liveGatheringDay: "Wednesday",
  foundingBonusEnrollmentLimit: 3,
  includedPersonalSessionMinutes: 45,
  includedPersonalSessionWindow: "Weeks 12–20, including time after the program concludes",
  includedPersonalSessionStartWeek: 12,
  includedPersonalSessionEndWeek: 20,
  additionalFoundingBonusSessionMinutes: 30,
  bridgeTrainingOptional: true,
  alternativeBridgePlacementDelivery: "pending_guideline_confirmation",
} as const;

export const reikiMasterMilestones = [
  { title: "Early bird enrollment closes", detail: reikiMasterProgram.earlyBirdDeadlineLabel },
  { title: "Regular tuition begins", detail: "January 11, 2027" },
  { title: "Optional live Bridge registration closes", detail: "January 19, 2027, at 5 PM ET" },
  { title: "Optional live Holy Fire® III Bridge Training", detail: "Tuesday, January 19, 2027, from 7–9 PM ET" },
  { title: "Bridge educational recording available", detail: "January 20, 2027" },
  { title: "Completion date for students choosing Bridge Training", detail: "By January 25, 2027" },
  { title: "Master Teacher enrollment closes", detail: reikiMasterProgram.enrollmentDeadlineLabel },
  { title: "First prerecorded Master module released", detail: "Thursday, January 28, 2027" },
  { title: "First live Master class", detail: "Wednesday, February 3, 2027, from 7–8 PM ET" },
  { title: "Final live gathering and graduation circle", detail: "June 2, 2027" },
] as const;

export const reikiMasterBridgePolicy = [
  "Holy Fire® III Bridge Training is optional. It is not a prerequisite for Master Program enrollment or certification. Qualified Reiki Level II practitioners from all Reiki lineages may apply without taking it.",
  "The Bridge offers an introduction to the Holy Fire® III approach and Level I & II Placements before the Master Program. Practitioners trained in another Reiki lineage may choose it to become more familiar with Holy Fire® III and experience these Placements before continuing into Master training.",
  "If you have already received qualifying Holy Fire® III Reiki Level I & II Placements, additional Bridge Training is not needed. Kate can review your training history if you are unsure.",
  "If you choose Bridge Training, complete its educational preparation and Holy Fire® III Reiki Level I & II Placements by January 25, 2027. Students who cannot attend the group training may complete recorded education with approved Placement arrangements.",
  "The alternative method for receiving Level I & II Placements remains pending confirmation of applicable Holy Fire® III teaching guidelines. Access to the educational recording does not confirm an alternative Placement delivery method or complete the Placements.",
] as const;

export const reikiMasterTuition = {
  earlyBirdPaidInFullCents: 199700,
  regularPaidInFullCents: 219700,
  earlyBirdInstallmentTotalCents: 229700,
  regularInstallmentTotalCents: 249700,
  installmentCounts: [4, 6, 8],
  bridgeGroupCents: 11100,
  bridgeRecordedEducationCents: 11100,
  bridgePrivateCents: 22200,
  privateMakeupCents: 7500,
  status: "approved_rates_checkout_pending_terms",
} as const;

// Kept as an alias for the staged enrollment service. Rates are now approved;
// the installment terms and all checkout activation remain unapproved.
export const reikiMasterTuitionProposal = reikiMasterTuition;

export function getReikiMasterEnrollmentWindow(now = new Date()): "early_bird" | "regular" | "closed" {
  const timestamp = now.getTime();
  if (!Number.isFinite(timestamp) || timestamp >= Date.parse(reikiMasterProgram.enrollmentEndsExclusive)) return "closed";
  return timestamp < Date.parse(reikiMasterProgram.earlyBirdEndsExclusive) ? "early_bird" : "regular";
}

export function splitReikiMasterTuition(totalCents: number, count: number) {
  if (
    !Number.isSafeInteger(totalCents) ||
    (totalCents !== reikiMasterTuition.earlyBirdInstallmentTotalCents && totalCents !== reikiMasterTuition.regularInstallmentTotalCents) ||
    ![4, 6, 8].includes(count)
  ) {
    throw new Error("Invalid founding cohort tuition schedule");
  }
  const recurringCents = Math.round(totalCents / count);
  return Array.from({ length: count }, (_, index) =>
    index === count - 1 ? totalCents - recurringCents * (count - 1) : recurringCents,
  );
}

export function formatReikiMasterMoney(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}
