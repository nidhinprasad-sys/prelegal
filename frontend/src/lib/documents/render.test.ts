import { describe, expect, it } from "vitest";

import { buildDocument, fillClause, orPlaceholder, toFilename } from "./render";
import { type Answers, type Clause, type DocumentDetail } from "./types";

const CLAUSE: Clause = {
  number: "5",
  level: 0,
  heading: "Term",
  body: [
    { kind: "text", value: "This Agreement commences on the " },
    { kind: "slot", value: "Effective Date" },
    { kind: "text", value: " and runs for the " },
    { kind: "slot", value: "Term" },
    { kind: "text", value: "." },
  ],
};

const DOCUMENT: DocumentDetail = {
  id: "mutual-nda",
  name: "Mutual Non-Disclosure Agreement",
  description: "A mutual NDA.",
  supplements: "",
  attribution: "Based on Mutual NDA by Common Paper, used under CC BY 4.0.",
  parties: ["First Party", "Second Party"],
  fields: [
    { name: "First Party", description: "The first party.", required: true },
    { name: "Second Party", description: "The second party.", required: true },
    { name: "Effective Date", description: "When it starts.", required: true },
    { name: "Term", description: "How long it runs.", required: false },
  ],
  clauses: [CLAUSE],
};

const FILLED: Answers = {
  "First Party": "Acme Holdings, Inc.",
  "Second Party": "Globex Corporation",
  "Effective Date": "2026-09-01",
  Term: "2 years",
};

describe("orPlaceholder", () => {
  it("brackets an unanswered field", () => {
    expect(orPlaceholder(undefined, "Governing Law")).toBe("[Governing Law]");
    expect(orPlaceholder("   ", "Governing Law")).toBe("[Governing Law]");
  });

  it("returns the answer when there is one", () => {
    expect(orPlaceholder("Delaware", "Governing Law")).toBe("Delaware");
  });
});

describe("fillClause", () => {
  it("substitutes answers into the template's prose", () => {
    expect(fillClause(CLAUSE, FILLED)).toBe(
      "This Agreement commences on the 2026-09-01 and runs for the 2 years.",
    );
  });

  it("brackets the slots it has no answer for", () => {
    expect(fillClause(CLAUSE, {})).toBe(
      "This Agreement commences on the [Effective Date] and runs for the [Term].",
    );
  });

  it("keeps the spacing around a substituted value", () => {
    // The backend deliberately preserves edge whitespace on text runs; losing it
    // would run values into the words either side.
    expect(fillClause(CLAUSE, { "Effective Date": "1 May 2026" })).toContain(
      "on the 1 May 2026 and runs",
    );
  });
});

describe("buildDocument", () => {
  it("puts a cover page in front of the standard terms", () => {
    const kinds = buildDocument(DOCUMENT, FILLED).map((block) => block.kind);

    expect(kinds[0]).toBe("title");
    expect(kinds).toContain("subtitle");
    expect(kinds.indexOf("signatures")).toBeLessThan(kinds.lastIndexOf("clause"));
  });

  it("renders both cover page sections", () => {
    const subtitles = buildDocument(DOCUMENT, FILLED)
      .filter((block) => block.kind === "subtitle")
      .map((block) => block.text);

    expect(subtitles).toEqual(["Cover Page", "Standard Terms"]);
  });

  it("gives the cover page a row per field", () => {
    const rows = buildDocument(DOCUMENT, FILLED).filter((block) => block.kind === "fieldRow");

    expect(rows.map((row) => row.label)).toEqual([
      "First Party",
      "Second Party",
      "Effective Date",
      "Term",
    ]);
  });

  it("marks which cover page rows are still unanswered", () => {
    const rows = buildDocument(DOCUMENT, {}).filter((block) => block.kind === "fieldRow");

    expect(rows.every((row) => !row.filled)).toBe(true);
    expect(rows[0].value).toBe("[First Party]");
  });

  it("reproduces the standard terms verbatim apart from the slots", () => {
    const clause = buildDocument(DOCUMENT, FILLED).find((block) => block.kind === "clause");

    expect(clause).toMatchObject({
      number: "5",
      level: 0,
      heading: "Term",
      text: "This Agreement commences on the 2026-09-01 and runs for the 2 years.",
    });
  });

  it("signs with the document's own parties", () => {
    const signatures = buildDocument(DOCUMENT, FILLED).find(
      (block) => block.kind === "signatures",
    );

    expect(signatures).toEqual({
      kind: "signatures",
      parties: [{ entityName: "Acme Holdings, Inc." }, { entityName: "Globex Corporation" }],
    });
  });

  it("ends with the licence attribution", () => {
    const blocks = buildDocument(DOCUMENT, FILLED);

    expect(blocks.at(-1)).toEqual({ kind: "footnote", text: DOCUMENT.attribution });
  });

  it("says so when the document supplements another agreement", () => {
    const addendum = { ...DOCUMENT, supplements: "cloud-service-agreement" };
    const text = buildDocument(addendum, FILLED)
      .filter((block) => block.kind === "paragraph")
      .map((block) => block.text)
      .join(" ");

    expect(text).toContain("does not stand alone");
  });
});

describe("toFilename", () => {
  it("names the file after the document and its parties", () => {
    expect(toFilename(DOCUMENT, FILLED)).toBe(
      "mutual-nda-acme-holdings-inc-globex-corporation.pdf",
    );
  });

  it("falls back to the document alone when the parties are unnamed", () => {
    expect(toFilename(DOCUMENT, {})).toBe("mutual-nda.pdf");
  });
});
