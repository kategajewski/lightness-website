// Business and educational policies supplied by Kate on December 2, 2026.
// These describe requirements for manual review. They do not issue certificates,
// validate a student's completion or enable payments or make-up bookings.
export type ReikiMasterPracticeRequirement = {
  key: string;
  label: string;
  count: number;
  minimumMinutes: number | null;
  description: string;
};

export const reikiMasterPracticeRequirements: readonly ReikiMasterPracticeRequirement[] = [
  {
    key: "self-reiki",
    label: "Self-Reiki sessions",
    count: 18,
    minimumMinutes: 20,
    description: "Complete and document at least 20 minutes of self-Reiki per session.",
  },
  {
    key: "reiki-for-others",
    label: "Reiki sessions given to others",
    count: 6,
    minimumMinutes: 45,
    description: "Complete and document at least 45 minutes per session given to others.",
  },
  {
    key: "distance-reiki",
    label: "Distance Reiki sessions",
    count: 4,
    minimumMinutes: 30,
    description: "Complete and document at least 30 minutes per distance Reiki session.",
  },
  {
    key: "aura-clearing-balancing",
    label: "Aura Clearing practice sessions",
    count: 2,
    minimumMinutes: null,
    description: "Complete and document two Aura Clearing practice sessions.",
  },
  {
    key: "experience-facilitation",
    label: "Practice facilitating a Holy Fire® Experience",
    count: 1,
    minimumMinutes: null,
    description: "Practice facilitating one Holy Fire® Experience after the corresponding teaching and required preparation.",
  },
  {
    key: "independent-exchange",
    label: "Independent Reiki exchange with another student",
    count: 1,
    minimumMinutes: null,
    description: "Arrange an exchange with another student, either virtually or in person, with an opportunity to give and receive Reiki.",
  },
];

export const reikiMasterPracticeGuidelines = [
  "Eligible practice completed during live classes may count toward these requirements.",
  "Advanced techniques may be incorporated into full Reiki sessions and documented toward multiple applicable requirements.",
  "A distance Reiki session may also count toward sessions given to others when it meets that category's minimum duration of 45 minutes. A 30-minute distance session alone does not meet the 45-minute requirement.",
  "Practice must follow the corresponding educational module and any required Placement or Ignition.",
  "Reiki Gridwork and Moving Meditation remain part of the educational curriculum. They are not required practice logs or certification assignments.",
] as const;

export const reikiMasterRequiredLiveEvents = [
  "Holy Fire® III Master Practitioner Placement (Third Placement)",
  "First Holy Fire® Ignition",
  "Second Holy Fire® Ignition",
  "Third Holy Fire® Ignition",
  "Fourth Holy Fire® Ignition",
] as const;

export const reikiMasterCertificationRequirements = [
  "Complete all required educational modules.",
  "Receive the Master Practitioner Placement and all four Holy Fire® Ignitions live. Recordings cannot substitute for these live requirements.",
  "Fulfill all other required training and experiential requirements.",
  "Complete and submit your Reiki practice logs for Kate's manual review and approval.",
] as const;

export const reikiMasterLogSubmissionPolicy = {
  monthsAfterProgram: 6,
  programConclusionDate: "2027-06-02",
  deadlineDate: "2027-12-02",
  deadlineLabel: "December 2, 2027",
  description: "Complete and submit your practice logs by December 2, 2027, six months after the program concludes on June 2, 2027. Extensions may be granted at Kate's discretion.",
  review: "Certificates are issued only following Kate's manual review and approval of the required training and completed practice logs.",
  paymentPlan: "An outstanding tuition balance under an agreed payment plan does not prevent certification. Scheduled tuition payments continue under the agreed plan.",
} as const;

export const reikiMasterRecordingAccessPolicy = {
  monthsAfterFinalGathering: 12,
  finalGatheringDate: "2027-06-02",
  availableThroughDate: "2028-06-02",
  availableThroughLabel: "June 2, 2028",
} as const;

export const reikiMasterAccessPolicies = [
  {
    title: "Prerecorded educational curriculum and bonus library",
    description: "Lifetime access for as long as the program and learning platform remain available.",
  },
  {
    title: "Eligible live class recordings",
    description: "Available throughout the program and for 12 months following the final scheduled live gathering on June 2, 2027, through June 2, 2028. Students are responsible for watching missed educational sessions and completing corresponding assignments.",
  },
  {
    title: "Downloadable educational resources",
    description: "You may retain downloadable worksheets, practice logs and permitted educational materials for your personal use. Materials may not be redistributed or shared without permission.",
  },
  {
    title: "Recording privacy",
    description: "Private breakout-room conversations will not be recorded. Sensitive personal sharing and experiential portions may be excluded from recordings to protect student privacy.",
  },
  {
    title: "Telegram guidance",
    description: "Private Telegram guidance is available throughout the 18-week program. Continued access to recordings does not extend active guidance or include ongoing individual coaching. Questions about missed educational sessions may be submitted during the active program period.",
  },
  {
    title: "Payment plans and educational access",
    description: "Extended payment plans do not extend or reduce educational access.",
  },
] as const;

export const reikiMasterMakeupGuidance = [
  "Attend all live gatherings whenever possible for experiential learning, guided practice and community connection. Missed partner practice may be completed independently with another student.",
  "If you miss a scheduled Placement or Ignition, one additional group make-up date is included at no additional cost for each Placement or Ignition. The alternative date depends on Kate's availability and the availability of the majority of students requiring that event's session. Individual scheduling preferences cannot be guaranteed.",
  "If neither group session is possible or you prefer an individual session, you may request a private 45-minute appointment at $75 per Placement or Ignition, subject to availability.",
  "Private Placement and Ignition appointments are separate from the complimentary 45-minute Personal Integration Session included in the program.",
  "All Master Practitioner Placement and Ignition make-up sessions must follow applicable Holy Fire® III teaching guidelines, including the required sequence and timing.",
] as const;
