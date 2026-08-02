import { describe, expect, it } from "vitest";

import { renderPdf } from "./pdf";
import { type Block } from "./types";

/** A document exercising every block kind the renderer handles. */
const BLOCKS: Block[] = [
  { kind: "title", text: "Cloud Service Agreement" },
  { kind: "subtitle", text: "Cover Page" },
  { kind: "paragraph", text: "This agreement consists of this Cover Page and the Standard Terms." },
  { kind: "fieldRow", label: "Customer", value: "Globex Corporation", filled: true },
  { kind: "fieldRow", label: "Governing Law", value: "[Governing Law]", filled: false },
  { kind: "paragraph", text: "By signing below, each party agrees.", emphasis: true },
  {
    kind: "signatures",
    parties: [{ entityName: "Acme Analytics, Inc." }, { entityName: "Globex Corporation" }],
  },
  { kind: "subtitle", text: "Standard Terms" },
  { kind: "clause", number: "1", level: 0, heading: "Service", text: "" },
  {
    kind: "clause",
    number: "1.1",
    level: 1,
    heading: "Access and Use",
    text: "Globex Corporation may access and use the Cloud Service.",
  },
  { kind: "clause", number: "1.1.a", level: 2, heading: "", text: "Subject to the Use Limitations." },
  { kind: "footnote", text: "Based on the Cloud Service Agreement by Common Paper, CC BY 4.0." },
];

describe("renderPdf", () => {
  it("renders every block kind without throwing", () => {
    expect(() => renderPdf(BLOCKS)).not.toThrow();
  });

  it("starts the Standard Terms on their own page", () => {
    // Cover page then terms: the two parts are executed as separate documents.
    expect(renderPdf(BLOCKS).getNumberOfPages()).toBeGreaterThanOrEqual(2);
  });

  it("does not open on a blank page when the first block is a subtitle", () => {
    const pdf = renderPdf([{ kind: "subtitle", text: "Standard Terms" }]);

    expect(pdf.getNumberOfPages()).toBe(1);
  });

  it("flows a long clause across pages rather than overflowing one", () => {
    const long = Array.from({ length: 40 }, (_, index) => ({
      kind: "clause" as const,
      number: `${index + 1}`,
      level: 0,
      heading: `Clause ${index + 1}`,
      text: "The Receiving Party shall hold the Confidential Information in strict confidence. ".repeat(6),
    }));

    expect(renderPdf(long).getNumberOfPages()).toBeGreaterThan(1);
  });

  it("handles a document with no signatures", () => {
    expect(() => renderPdf([{ kind: "signatures", parties: [] }])).not.toThrow();
  });

  it("produces a saveable PDF", () => {
    const output = renderPdf(BLOCKS).output("arraybuffer");

    // Every PDF begins with the %PDF- header.
    expect(new TextDecoder().decode(output.slice(0, 5))).toBe("%PDF-");
  });
});
