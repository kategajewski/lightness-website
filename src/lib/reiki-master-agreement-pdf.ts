import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { renderReikiMasterAgreementCopy } from "@/lib/reiki-master-agreement-copy";

const pageWidth = 612;
const pageHeight = 792;
const margin = 50;
const contentWidth = pageWidth - margin * 2;
const bottom = 64;
const colors = {
  paper: rgb(245 / 255, 238 / 255, 227 / 255),
  ink: rgb(35 / 255, 64 / 255, 58 / 255),
  muted: rgb(60 / 255, 79 / 255, 70 / 255),
  rose: rgb(242 / 255, 221 / 255, 211 / 255),
  line: rgb(201 / 255, 162 / 255, 74 / 255),
};
let assetFiles: Promise<[Buffer, Buffer, Buffer]> | undefined;

function getAssets() {
  assetFiles ??= Promise.all([
    readFile(path.join(process.cwd(), "public/fonts/intake/DejaVuSans.ttf")),
    readFile(path.join(process.cwd(), "public/fonts/intake/DejaVuSans-Bold.ttf")),
    readFile(path.join(process.cwd(), "public/homepage-images/hand-logo.png")),
  ]).catch(() => {
    assetFiles = undefined;
    throw new Error("The enrollment agreement PDF could not be prepared.");
  });
  return assetFiles;
}

/** Lay out the validated retained copy without replacing its accepted terms. */
export async function createReikiMasterAgreementPdf(input: Parameters<typeof renderReikiMasterAgreementCopy>[0]): Promise<Buffer> {
  const copy = renderReikiMasterAgreementCopy(input);
  const billing = input.recordKind === "billing_schedule";
  const prepared = !billing && (input.stage === "prepared" || !input.acceptedAt);
  const recordLabel = billing ? "Confirmed payment schedule" : prepared ? "Prepared agreement for review" : "Enrollment agreement";
  const bodySize = input.documentFormat === "bridge_text" ? 10.5 : 10.75;
  const bodyLeading = input.documentFormat === "bridge_text" ? 15.25 : 16.25;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(input.title || "Reiki Rising enrollment agreement");
  pdf.setAuthor("Be The Lightness Inc.");
  pdf.setSubject(recordLabel);
  pdf.setCreator("The Lightness of Being");
  const [regularBytes, boldBytes, logoBytes] = await getAssets();
  const options = { subset: true, features: { liga: false, clig: false } };
  const regular = await pdf.embedFont(regularBytes, options);
  const bold = await pdf.embedFont(boldBytes, options);
  const logo = await pdf.embedPng(logoBytes);
  const boldCharacters = new Set(bold.getCharacterSet());
  const characters = new Set(regular.getCharacterSet().filter(code => boldCharacters.has(code)));
  let escapedUnicode = false;

  function safeText(text: string) {
    return Array.from(text.replace(/\r\n?/g, "\n")).map(character => {
      if (character === "\n") return character;
      if (character === "\t") return "    ";
      const code = character.codePointAt(0)!;
      if (code >= 32 && characters.has(code)) return character;
      escapedUnicode = true;
      return `[U+${code.toString(16).toUpperCase().padStart(4, "0")}]`;
    }).join("");
  }

  function wrap(text: string, font: PDFFont, size: number, width = contentWidth) {
    const lines: string[] = [];
    for (const paragraph of safeText(text).split("\n")) {
      if (!paragraph) { lines.push(""); continue; }
      let line = "";
      for (const token of paragraph.match(/\S+|\s+/gu) ?? []) {
        if (font.widthOfTextAtSize(line + token, size) <= width) { line += token; continue; }
        if (line) { lines.push(line.trimEnd()); line = ""; }
        if (!token.trim()) continue;
        if (font.widthOfTextAtSize(token, size) <= width) { line = token; continue; }
        for (const character of Array.from(token)) {
          if (line && font.widthOfTextAtSize(line + character, size) > width) { lines.push(line); line = ""; }
          line += character;
        }
      }
      if (line) lines.push(line.trimEnd());
    }
    return lines;
  }

  let page!: PDFPage;
  let y = 0;
  function nextPage(first = false) {
    page = pdf.addPage([pageWidth, pageHeight]);
    page.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: colors.paper });
    page.drawText("THE LIGHTNESS OF BEING", { x: margin, y: 744, font: bold, size: 8.25, color: colors.muted });
    if (first) {
      page.drawText("Reiki Rising", { x: margin, y: 706, font: bold, size: 27, color: colors.ink });
      page.drawText(recordLabel, { x: margin, y: 684, font: regular, size: 11, color: colors.muted });
      page.drawImage(logo, { x: pageWidth - margin - 54, y: 697, width: 54, height: 54 });
      page.drawLine({ start: { x: margin, y: 669 }, end: { x: pageWidth - margin, y: 669 }, color: colors.line, thickness: 0.8 });
      y = 648;
    } else {
      page.drawText("Reiki Rising", { x: margin, y: 721, font: bold, size: 14, color: colors.ink });
      const label = recordLabel;
      page.drawText(label, { x: pageWidth - margin - regular.widthOfTextAtSize(label, 8.5), y: 724, font: regular, size: 8.5, color: colors.muted });
      page.drawLine({ start: { x: margin, y: 708 }, end: { x: pageWidth - margin, y: 708 }, color: colors.line, thickness: 0.7 });
      y = 685;
    }
  }
  function ensure(height: number) { if (y - height < bottom) nextPage(); }
  function paragraph(text: string, settings: { bold?: boolean; size?: number; gap?: number; leading?: number; x?: number; width?: number; muted?: boolean } = {}) {
    const font = settings.bold ? bold : regular;
    const size = settings.size ?? bodySize;
    const leading = settings.leading ?? bodyLeading;
    const x = settings.x ?? margin;
    const lines = wrap(text, font, size, settings.width ?? contentWidth);
    if (lines.length <= 7) ensure(lines.length * leading);
    let index = 0;
    while (index < lines.length) {
      let fits = Math.floor((y - bottom) / leading);
      if (fits < Math.min(2, lines.length - index)) { nextPage(); fits = Math.floor((y - bottom) / leading); }
      let count = Math.min(fits, lines.length - index);
      if (lines.length - index - count === 1 && count > 2) count--;
      for (const line of lines.slice(index, index + count)) {
        if (line) page.drawText(line, { x, y, font, size, color: settings.muted ? colors.muted : colors.ink });
        y -= leading;
      }
      index += count;
      if (index < lines.length) nextPage();
    }
    y -= settings.gap ?? (input.documentFormat === "bridge_text" ? 6 : 8);
  }
  function heading(text: string, following = "") {
    const height = wrap(text, bold, 12.25).length * 17;
    const followingLines = following ? wrap(following, regular, bodySize).length : 2;
    ensure(height + bodyLeading * (followingLines <= 7 ? followingLines : 2) + 16);
    y -= 8;
    paragraph(text, { bold: true, size: 12.25, leading: 17, gap: 7 });
  }

  const blocks = copy.replace(/\r\n?/g, "\n").split("\n\n").flatMap(block => {
    if (input.documentFormat !== "bridge_text") return [block];
    const breakAt = block.indexOf("\n");
    const first = block.slice(0, breakAt);
    // Retained Bridge text places each section title directly above its first
    // paragraph. Split that layout boundary without changing either string.
    if (breakAt > 0 && first.length < 110 && !first.includes(":") && !/[.!?]$/.test(first)) return [first, block.slice(breakAt + 1)];
    return [block];
  });
  const sectionTitles = new Set<string>();
  if (input.documentFormat !== "bridge_text") {
    const retained = JSON.parse(input.document) as { sections: { title: string }[] };
    for (const section of retained.sections) sectionTitles.add(section.title);
  }
  const isHeading = (block: string) => sectionTitles.has(block) || (!block.includes("\n") && !block.includes(":") && block.length < 110 && !/[.!?]$/.test(block));
  let bodyStart = blocks.findIndex((block, index) => index > 1 && isHeading(block));
  if (bodyStart < 0) bodyStart = blocks.length - 1;
  const overview = blocks.slice(1, bodyStart);

  nextPage(true);
  paragraph(blocks[0], { bold: true, size: 11, leading: 15.5, gap: 13 });
  const financial = overview.filter(block => /^(Full tuition:|Selected schedule:|Selected amount:)/.test(block));
  const details = overview.filter(block => !financial.includes(block));
  const columnWidth = (contentWidth - 48) / 2;
  function overviewLines(entries: string[]) {
    return entries.flatMap(entry => {
      const total = entry.startsWith("Full tuition:");
      const font = total ? bold : regular;
      const size = total ? 13 : 10.5;
      const leading = total ? 20 : 14.75;
      return [...wrap(entry, font, size, columnWidth).map(text => ({ text, font, size, leading })), { text: "", font, size, leading: 7 }];
    });
  }
  const left = overviewLines(details);
  const right = overviewLines(financial);
  const cardHeight = Math.max(...[left, right].map(lines => lines.reduce((sum, line) => sum + line.leading, 0))) + 47;
  if (cardHeight <= 245 && y - cardHeight >= bottom + 65) {
    const top = y;
    page.drawRectangle({ x: margin, y: top - cardHeight, width: contentWidth, height: cardHeight, color: colors.rose });
    page.drawText(billing ? "YOUR BILLING SCHEDULE" : prepared ? "YOUR PREPARED AGREEMENT" : "YOUR ENROLLMENT", { x: margin + 15, y: top - 21, size: 8.5, font: bold, color: colors.muted });
    for (const [index, lines] of [left, right].entries()) {
      let lineY = top - 42;
      for (const line of lines) {
        if (line.text) page.drawText(line.text, { x: margin + 15 + index * (columnWidth + 18), y: lineY, font: line.font, size: line.size, color: colors.ink });
        lineY -= line.leading;
      }
    }
    y = top - cardHeight - 17;
  } else {
    for (const block of overview) paragraph(block, { size: 10.5, leading: 15 });
    y -= 5;
  }

  const bodyBlocks = blocks.slice(bodyStart);
  for (const [index, block] of bodyBlocks.entries()) {
    if (/^(ANNUAL PERCENTAGE RATE:|FINANCE CHARGE:)/.test(block)) {
      ensure(43);
      paragraph(block, { bold: true, size: 15, leading: 20, gap: 10 });
    } else if (/^Acknowledgments (accepted|to review):\n/.test(block) || block.startsWith("Electronic delivery receipt:\n")) {
      const [title, ...items] = block.split("\n");
      heading(title, items[0]);
      for (const item of items) paragraph(item, { x: margin + 8, width: contentWidth - 8, gap: 5 });
    } else if (isHeading(block)) heading(block, bodyBlocks[index + 1]);
    else paragraph(block);
  }
  if (escapedUnicode) {
    paragraph("Characters outside the embedded font are shown as [U+XXXX]. The attached text preserves the original characters.", { size: 9, leading: 13, muted: true });
  }
  await pdf.attach(Buffer.from(copy, "utf8"), billing ? "confirmed-payment-schedule.txt" : prepared ? "prepared-agreement.txt" : "accepted-agreement.txt", { mimeType: "text/plain", description: billing ? "Exact confirmed payment schedule" : prepared ? "Exact prepared review copy" : "Exact retained agreement copy" });
  await pdf.attach(Buffer.from(input.document, "utf8"), billing ? "retained-payment-schedule.json" : input.documentFormat === "bridge_text" ? "retained-agreement.txt" : "retained-agreement.json", {
    mimeType: input.documentFormat === "bridge_text" ? "text/plain" : "application/json", description: "Original retained agreement document",
  });
  const pages = pdf.getPages();
  for (const [index, current] of pages.entries()) {
    current.drawLine({ start: { x: margin, y: 43 }, end: { x: pageWidth - margin, y: 43 }, color: colors.line, thickness: 0.6 });
    current.drawText("Be The Lightness Inc.", { x: margin, y: 28, font: regular, size: 8, color: colors.muted });
    const number = `Page ${index + 1} of ${pages.length}`;
    current.drawText(number, { x: pageWidth - margin - regular.widthOfTextAtSize(number, 8), y: 28, font: regular, size: 8, color: colors.muted });
  }
  return Buffer.from(await pdf.save());
}
