import { describe, expect, it } from "vitest";

import { applyUpdates, carryOver, isComplete, missingFields, partitionFields } from "./answers";
import { type DocumentDetail } from "./types";

function document(
  id: string,
  fields: [name: string, required: boolean][],
): DocumentDetail {
  return {
    id,
    name: id,
    description: "",
    supplements: "",
    attribution: "",
    parties: [],
    fields: fields.map(([name, required]) => ({ name, description: "", required })),
    clauses: [],
  };
}

const NDA = document("mutual-nda", [
  ["Governing Law", true],
  ["Purpose", true],
  ["Term", false],
]);

const PILOT = document("pilot-agreement", [
  ["Governing Law", true],
  ["Pilot Period", true],
]);

describe("missingFields", () => {
  it("lists the unanswered required fields in the document's order", () => {
    expect(missingFields(NDA, {})).toEqual(["Governing Law", "Purpose"]);
  });

  it("ignores optional fields", () => {
    expect(missingFields(NDA, { "Governing Law": "Delaware", Purpose: "a partnership" })).toEqual(
      [],
    );
  });

  it("treats a whitespace-only answer as missing", () => {
    expect(missingFields(NDA, { "Governing Law": "   ", Purpose: "x" })).toEqual(["Governing Law"]);
  });
});

describe("isComplete", () => {
  it("is false until every required field is answered", () => {
    expect(isComplete(NDA, { "Governing Law": "Delaware" })).toBe(false);
  });

  it("is true with the required fields answered and the optional one blank", () => {
    expect(isComplete(NDA, { "Governing Law": "Delaware", Purpose: "a partnership" })).toBe(true);
  });
});

describe("carryOver", () => {
  it("keeps answers the new document also has a field for", () => {
    const carried = carryOver(PILOT, { "Governing Law": "Delaware", Purpose: "a partnership" });

    expect(carried).toEqual({ "Governing Law": "Delaware" });
  });

  it("drops blank answers rather than carrying empty strings", () => {
    expect(carryOver(PILOT, { "Governing Law": "  " })).toEqual({});
  });

  it("keeps everything when the document is unchanged", () => {
    const answers = { "Governing Law": "Delaware", Purpose: "a partnership" };

    expect(carryOver(NDA, answers)).toEqual(answers);
  });
});

describe("applyUpdates", () => {
  it("merges a turn's values in", () => {
    expect(applyUpdates(NDA, { "Governing Law": "Delaware" }, { Purpose: "a partnership" })).toEqual(
      { "Governing Law": "Delaware", Purpose: "a partnership" },
    );
  });

  it("overwrites a corrected value", () => {
    expect(applyUpdates(NDA, { "Governing Law": "Delaware" }, { "Governing Law": "New York" })).toEqual(
      { "Governing Law": "New York" },
    );
  });

  it("ignores a field the document does not have", () => {
    expect(applyUpdates(NDA, {}, { "Target Uptime": "99.9%" })).toEqual({});
  });

  it("does not mutate the answers it was given", () => {
    const answers = { "Governing Law": "Delaware" };
    applyUpdates(NDA, answers, { Purpose: "a partnership" });

    expect(answers).toEqual({ "Governing Law": "Delaware" });
  });

  it("merges onto the answers as they stand, so an edit made mid-turn survives", () => {
    // What DocumentCreator does with a functional setState when a reply lands.
    const editedWhileWaiting = { Purpose: "typed by hand" };

    expect(applyUpdates(NDA, editedWhileWaiting, { "Governing Law": "Delaware" })).toEqual({
      Purpose: "typed by hand",
      "Governing Law": "Delaware",
    });
  });
});

describe("partitionFields", () => {
  it("separates required from optional, keeping order", () => {
    const { required, optional } = partitionFields(NDA);

    expect(required.map((f) => f.name)).toEqual(["Governing Law", "Purpose"]);
    expect(optional.map((f) => f.name)).toEqual(["Term"]);
  });
});
