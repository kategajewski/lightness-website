import { formatReikiMasterMoney } from "@/lib/reiki-master-program";

export function renderReikiMasterAgreementCopy(input: { document: string; version: string; acceptedAt?: string; name?: string; totalTuitionCents?: number; paymentsCents?: readonly number[]; title?: string; documentFormat?: "json" | "bridge_text" }) {
  const schedule = input.paymentsCents;
  const complimentaryBridge = input.documentFormat === "bridge_text" && input.totalTuitionCents === 0 && schedule?.length === 1 && schedule[0] === 0;
  if (schedule && (schedule.some((amount) => !Number.isSafeInteger(amount) || amount < 0 || (amount === 0 && !complimentaryBridge)) || schedule.reduce((sum, amount) => sum + amount, 0) !== input.totalTuitionCents)) throw new Error("The retained payment schedule is invalid");
  const details = [
    input.name ? `Student: ${input.name}` : undefined,
    input.acceptedAt ? `Accepted at: ${input.acceptedAt}` : undefined,
    typeof input.totalTuitionCents === "number" ? `Full tuition: ${formatReikiMasterMoney(input.totalTuitionCents)}` : undefined,
    schedule ? `Selected schedule:\n${schedule.map((amount, index) => `Payment ${index + 1}${index === 0 ? " at enrollment" : " monthly"}: ${formatReikiMasterMoney(amount)}`).join("\n")}` : undefined,
  ];
  if (input.documentFormat === "bridge_text") {
    // Bridge orders retain their quoted plain-text document. Never substitute
    // today's terms or infer this format for a malformed Master JSON record.
    const blocks = input.document.replace(/\r\n?/g, "\n").split("\n\n");
    if (blocks[0] !== "Holy Fire III Bridge Training: separate purchase agreement" || !input.version || /[\r\n]/.test(input.version) || blocks[1] !== `Agreement version: ${input.version}` ||
      !/^Selected option: (Live group|Private appointment|Recorded education with approved Placement arrangements)$/.test(blocks[2] || "") || !blocks[3]?.startsWith("Selected amount: ") || blocks.length < 6) throw new Error("The retained Bridge agreement is invalid");
    if (typeof input.totalTuitionCents === "number") {
      const quotedAmount = input.totalTuitionCents === 0 ? "Complimentary confirmed group enrollment bonus" : formatReikiMasterMoney(input.totalTuitionCents);
      if (blocks[3] !== `Selected amount: ${quotedAmount}` || (input.totalTuitionCents === 0 && blocks[2] !== "Selected option: Live group")) throw new Error("The retained Bridge quote is invalid");
    }
    return [blocks[0], "Be The Lightness Inc.", blocks[1], ...details, ...blocks.slice(2)].filter(Boolean).join("\n\n");
  }
  const retained = JSON.parse(input.document) as { version?: unknown; sections?: { title?: unknown; paragraphs?: unknown }[]; checkoutAcknowledgments?: unknown };
  if (retained.version !== input.version || !Array.isArray(retained.sections)) throw new Error("The retained agreement is invalid");
  const sections = retained.sections.map((section) => {
    if (typeof section.title !== "string" || !Array.isArray(section.paragraphs) || section.paragraphs.some((paragraph) => typeof paragraph !== "string")) throw new Error("The retained agreement is incomplete");
    return `${section.title}\n\n${section.paragraphs.join("\n\n")}`;
  });
  return [
    input.title || "Reiki Rising: Usui / Holy Fire III Reiki Master Teacher Program",
    "Be The Lightness Inc.",
    `Enrollment agreement version: ${input.version}`,
    ...details,
    ...sections,
    Array.isArray(retained.checkoutAcknowledgments) ? `Acknowledgments accepted:\n${retained.checkoutAcknowledgments.filter((item) => typeof item === "string").map((item) => `- ${item}`).join("\n")}` : undefined,
    "Please retain this agreement with your confirmation. Master tuition and separately purchased Bridge Training are handled independently. Written questions or cancellation requests: kate@bethelightness.com.",
  ].filter(Boolean).join("\n\n");
}
