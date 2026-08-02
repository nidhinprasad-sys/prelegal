/** Working with the values collected for a document. */

import { type Answers, type DocumentDetail, type Field } from "./types";

/** Field names with no usable answer, in the document's own field order. */
export function missingFields(document: DocumentDetail, answers: Answers): string[] {
  return document.fields
    .filter((field) => field.required && !answers[field.name]?.trim())
    .map((field) => field.name);
}

/** Whether every required field has an answer, and so a PDF can be produced. */
export function isComplete(document: DocumentDetail, answers: Answers): boolean {
  return missingFields(document, answers).length === 0;
}

/**
 * Keeps the answers that still apply after a change of document.
 *
 * Effective Date, Governing Law, Chosen Courts and the party names recur across
 * most of these agreements, so switching part-way should not restart the
 * interview. Anything the new document has no field for is dropped, which
 * mirrors what the backend does when it builds the prompt.
 */
export function carryOver(document: DocumentDetail, answers: Answers): Answers {
  const carried: Answers = {};

  for (const field of document.fields) {
    const value = answers[field.name]?.trim();
    if (value) carried[field.name] = value;
  }

  return carried;
}

/** Applies a turn's updates, ignoring names the document does not have. */
export function applyUpdates(
  document: DocumentDetail,
  answers: Answers,
  updates: Answers,
): Answers {
  const known = new Set(document.fields.map((field) => field.name));
  const next = { ...answers };

  for (const [name, value] of Object.entries(updates)) {
    if (known.has(name) && typeof value === "string") {
      next[name] = value;
    }
  }

  return next;
}

/** Groups a document's fields so the form can show the important ones first. */
export function partitionFields(document: DocumentDetail): {
  required: Field[];
  optional: Field[];
} {
  return {
    required: document.fields.filter((field) => field.required),
    optional: document.fields.filter((field) => !field.required),
  };
}
