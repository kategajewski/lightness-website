export const REIKI_MASTER_INTEREST_TYPE = "reiki-master-mentorship";
export const REIKI_MASTER_CONTACT_CONSENT_VERSION = "2026-12-02";

export const reikiMasterPlacementOptions = [
  { value: "already_received", label: "Yes, I have received Holy Fire® III Reiki Level I and II Placements" },
  { value: "needs_bridge", label: "No, I have not received these Placements" },
  { value: "unsure", label: "I am not sure and would like Kate to review" },
] as const;

export type ReikiMasterPlacementStatus = (typeof reikiMasterPlacementOptions)[number]["value"];

export function isReikiMasterPlacementStatus(value: string): value is ReikiMasterPlacementStatus {
  return reikiMasterPlacementOptions.some((option) => option.value === value);
}

export function getReikiMasterPlacementReview(status: ReikiMasterPlacementStatus) {
  return reikiMasterPlacementOptions.find((option) => option.value === status)!.label;
}

export type ReikiMasterInterestValues = {
  name: string;
  email: string;
  reikiTraining: string;
  holyFirePlacements: ReikiMasterPlacementStatus | "";
  questions: string;
  contactConsent: boolean;
};

export type ReikiMasterInterestErrors = Partial<
  Record<keyof ReikiMasterInterestValues, string>
>;

export type ReikiMasterInterestState = {
  status: "idle" | "error" | "saved";
  message: string;
  errors: ReikiMasterInterestErrors;
};

export const initialReikiMasterInterestState: ReikiMasterInterestState = {
  status: "idle",
  message: "",
  errors: {},
};

export function parseReikiMasterInterest(formData: FormData) {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value.trim() : "";
  };
  const placementStatus = text("holyFirePlacements");
  const values: ReikiMasterInterestValues = {
    name: text("name"),
    email: text("email").toLowerCase(),
    reikiTraining: text("reikiTraining"),
    holyFirePlacements: isReikiMasterPlacementStatus(placementStatus) ? placementStatus : "",
    questions: text("questions"),
    contactConsent: formData.get("contactConsent") === "yes",
  };
  const errors: ReikiMasterInterestErrors = {};

  if (values.name.length < 2 || values.name.length > 120 || /[\r\n]/.test(values.name)) {
    errors.name = "Please enter your name using 2 to 120 characters.";
  }
  if (values.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.email = "Please enter a valid email address, such as name@example.com.";
  }
  if (!values.reikiTraining || values.reikiTraining.length > 4000) {
    errors.reikiTraining = "Please share your Reiki training in 4,000 characters or fewer.";
  }
  if (!values.holyFirePlacements) {
    errors.holyFirePlacements = "Please choose your Placement history, or select that you are unsure so Kate can review it.";
  }
  if (values.questions.length > 2000) {
    errors.questions = "Please keep your questions to 2,000 characters or fewer.";
  }
  if (!values.contactConsent) {
    errors.contactConsent = "Please confirm that Kate may contact you about this program.";
  }

  return { values, errors };
}
