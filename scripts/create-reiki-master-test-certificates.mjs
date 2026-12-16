import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

// These documents are deliberately invalid as Reiki credentials. Use them only
// with the isolated local test environment, never for an actual enrollment.
const directory = path.resolve(process.argv[2] || "/private/tmp/reiki-master-test-certificates");
await mkdir(directory, { recursive: true, mode: 0o700 });

for (const [filename, student, date] of [
  ["new-student.pdf", "Synthetic New Student", "June 1, 2026"],
  ["existing-student.pdf", "Synthetic Existing Student", "June 1, 2026"],
  ["recent-reiki-rising-student.pdf", "Synthetic Recent Reiki Rising Student", "November 1, 2026"],
]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([612, 792]);
  page.drawText("TEST FILE ONLY", { x: 48, y: 720, size: 30, font: bold, color: rgb(0.65, 0.1, 0.1) });
  page.drawText("NOT A REIKI CERTIFICATE", { x: 48, y: 675, size: 24, font: bold });
  const lines = [
    "This synthetic file is for controlled software testing only.",
    "It does not certify training, practice or Reiki qualifications.",
    "No real student information is included.",
    "",
    `Synthetic student: ${student}`,
    `Training completion date (sample data): ${date}`,
    `Unique fixture ID: ${randomUUID()}`,
  ];
  lines.forEach((line, index) => page.drawText(line, { x: 48, y: 615 - index * 28, size: 12, font }));
  pdf.setTitle("Synthetic enrollment test file: not a Reiki certificate");
  const destination = path.join(directory, filename);
  await writeFile(destination, await pdf.save(), { mode: 0o600 });
  console.log(`Prepared synthetic fixture: ${destination}`);
}
