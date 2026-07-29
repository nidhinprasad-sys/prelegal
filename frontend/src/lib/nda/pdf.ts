/**
 * Renders the document model to a PDF in the browser.
 *
 * Uses jsPDF's built-in Times family, which produces real selectable text with
 * no embedded font files — important both for a legal document and for keeping
 * the bundle small. This module is imported dynamically so jsPDF stays out of
 * the initial page bundle.
 */

import { jsPDF } from "jspdf";

import { type Block } from "./types";

/** US Letter at 72 dpi, in points. */
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;

const MARGIN_X = 72;
const MARGIN_TOP = 72;
/** Leaves room above the bottom edge for the page-number footer. */
const MARGIN_BOTTOM = 84;

const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const BODY_SIZE = 11;
const BODY_LEADING = 15;
const TITLE_SIZE = 15;
const FOOTER_SIZE = 9;

const PARAGRAPH_GAP = 10;
const CLAUSE_GAP = 16;

const SIGNATURE_COLUMN_GAP = 36;
const SIGNATURE_LINE_HEIGHT = 26;
const SIGNATURE_LABELS = ["By:", "Name:", "Title:", "Date:"];

type FontStyle = "normal" | "bold" | "italic";

/** Tracks the vertical writing position across page breaks. */
interface Cursor {
  y: number;
}

/** Starts a new page if `needed` points will not fit in the current one. */
function ensureSpace(doc: jsPDF, cursor: Cursor, needed: number): void {
  if (cursor.y + needed <= PAGE_HEIGHT - MARGIN_BOTTOM) return;
  doc.addPage();
  cursor.y = MARGIN_TOP;
}

/**
 * Writes wrapped text, breaking to a new page between lines so that long
 * paragraphs flow across pages instead of overflowing.
 */
function writeText(
  doc: jsPDF,
  cursor: Cursor,
  text: string,
  options: { style?: FontStyle; size?: number; align?: "left" | "center" } = {},
): void {
  const { style = "normal", size = BODY_SIZE, align = "left" } = options;

  doc.setFont("times", style);
  doc.setFontSize(size);

  const leading = size === BODY_SIZE ? BODY_LEADING : size * 1.35;
  const lines = doc.splitTextToSize(text, CONTENT_WIDTH) as string[];

  for (const line of lines) {
    ensureSpace(doc, cursor, leading);
    if (align === "center") {
      doc.text(line, PAGE_WIDTH / 2, cursor.y, { align: "center" });
    } else {
      doc.text(line, MARGIN_X, cursor.y);
    }
    cursor.y += leading;
  }
}

/** Lays out one execution column per party, side by side. */
function writeSignatures(doc: jsPDF, cursor: Cursor, parties: { entityName: string }[]): void {
  const columnWidth = (CONTENT_WIDTH - SIGNATURE_COLUMN_GAP) / 2;
  const blockHeight = BODY_LEADING * 2 + SIGNATURE_LABELS.length * SIGNATURE_LINE_HEIGHT;

  // Keep the whole execution block on a single page.
  ensureSpace(doc, cursor, blockHeight);
  const top = cursor.y;

  parties.forEach((party, index) => {
    const left = MARGIN_X + index * (columnWidth + SIGNATURE_COLUMN_GAP);
    let y = top;

    doc.setFont("times", "bold");
    doc.setFontSize(BODY_SIZE);
    const nameLines = doc.splitTextToSize(party.entityName.toUpperCase(), columnWidth) as string[];
    for (const line of nameLines) {
      doc.text(line, left, y);
      y += BODY_LEADING;
    }

    y += BODY_LEADING;

    doc.setFont("times", "normal");
    for (const label of SIGNATURE_LABELS) {
      doc.text(label, left, y);
      const labelWidth = doc.getTextWidth(label) + 6;
      doc.setLineWidth(0.5);
      doc.line(left + labelWidth, y + 2, left + columnWidth, y + 2);
      y += SIGNATURE_LINE_HEIGHT;
    }
  });

  cursor.y = top + blockHeight;
}

/** Stamps "Page N of M" on every page, once the total is known. */
function writeFooters(doc: jsPDF): void {
  const total = doc.getNumberOfPages();

  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page);
    doc.setFont("times", "normal");
    doc.setFontSize(FOOTER_SIZE);
    doc.text(`Page ${page} of ${total}`, PAGE_WIDTH / 2, PAGE_HEIGHT - 48, { align: "center" });
  }
}

/** Renders the document model into a jsPDF instance. */
export function renderPdf(blocks: Block[]): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const cursor: Cursor = { y: MARGIN_TOP };

  for (const block of blocks) {
    switch (block.kind) {
      case "title":
        writeText(doc, cursor, block.text, { style: "bold", size: TITLE_SIZE, align: "center" });
        cursor.y += CLAUSE_GAP;
        break;

      case "paragraph":
        writeText(doc, cursor, block.text, { style: block.emphasis ? "bold" : "normal" });
        cursor.y += PARAGRAPH_GAP;
        break;

      case "clause": {
        // Keep the heading with at least the first line of its body.
        ensureSpace(doc, cursor, BODY_LEADING * 2);
        writeText(doc, cursor, `${block.number}. ${block.heading}`, { style: "bold" });
        cursor.y += 4;
        block.body.forEach((paragraph, index) => {
          writeText(doc, cursor, paragraph);
          if (index < block.body.length - 1) cursor.y += PARAGRAPH_GAP;
        });
        cursor.y += CLAUSE_GAP;
        break;
      }

      case "signatures":
        cursor.y += PARAGRAPH_GAP;
        writeSignatures(doc, cursor, block.parties);
        break;
    }
  }

  writeFooters(doc);
  return doc;
}

/** Renders the document and prompts the browser to save it. */
export function downloadPdf(blocks: Block[], filename: string): void {
  const doc = renderPdf(blocks);
  doc.setProperties({ title: "Mutual Non-Disclosure Agreement", creator: "Prelegal" });
  doc.save(filename);
}
