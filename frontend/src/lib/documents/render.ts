/**
 * Turns a document and its answers into the block model.
 *
 * The output has two parts, following how Common Paper agreements are actually
 * executed: a Cover Page carrying everything the parties agreed, then the
 * Standard Terms reproduced unchanged. The product never rewrites the Standard
 * Terms — it only fills the slots the template marks, and even those appear in
 * the prose exactly where the template put them.
 */

import { type Answers, type Block, type Clause, type DocumentDetail } from "./types";

/** Wraps an unanswered field so the preview reads as a document rather than collapsing into gaps. */
export function orPlaceholder(value: string | undefined, label: string): string {
  return value?.trim() || `[${label}]`;
}

/** Fills one clause's slots, bracketing anything still unanswered. */
export function fillClause(clause: Clause, answers: Answers): string {
  return clause.body
    .map((segment) =>
      segment.kind === "text" ? segment.value : orPlaceholder(answers[segment.value], segment.value),
    )
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDocument(document: DocumentDetail, answers: Answers): Block[] {
  return [
    ...buildCoverPage(document, answers),
    ...buildStandardTerms(document, answers),
  ];
}

function buildCoverPage(document: DocumentDetail, answers: Answers): Block[] {
  const blocks: Block[] = [
    { kind: "title", text: document.name },
    { kind: "subtitle", text: "Cover Page" },
    {
      kind: "paragraph",
      text:
        `This ${document.name} consists of this Cover Page and the Standard Terms that follow it. ` +
        `The Cover Page records what the parties have agreed; where the two conflict, the Cover Page controls.`,
    },
  ];

  if (document.supplements) {
    blocks.push({
      kind: "paragraph",
      emphasis: true,
      text: "This document supplements a separate agreement between the parties and does not stand alone.",
    });
  }

  for (const field of document.fields) {
    blocks.push({
      kind: "fieldRow",
      label: field.name,
      value: orPlaceholder(answers[field.name], field.name),
      filled: Boolean(answers[field.name]?.trim()),
    });
  }

  blocks.push({
    kind: "paragraph",
    emphasis: true,
    text: `By signing below, each party agrees to this ${document.name} as of the Effective Date.`,
  });

  blocks.push({
    kind: "signatures",
    parties: document.parties.map((party) => ({
      entityName: orPlaceholder(answers[party], party),
    })),
  });

  return blocks;
}

function buildStandardTerms(document: DocumentDetail, answers: Answers): Block[] {
  const blocks: Block[] = [{ kind: "subtitle", text: "Standard Terms" }];

  for (const clause of document.clauses) {
    const text = fillClause(clause, answers);
    // Section headers carry a heading and no prose of their own; keeping them
    // preserves the template's structure in the rendered document.
    if (!text && !clause.heading) continue;

    blocks.push({
      kind: "clause",
      number: clause.number,
      level: clause.level,
      heading: clause.heading,
      text,
    });
  }

  if (document.attribution) {
    blocks.push({ kind: "footnote", text: document.attribution });
  }

  return blocks;
}

/** Turns a document name and its party values into a safe download filename. */
export function toFilename(document: DocumentDetail, answers: Answers): string {
  const slug = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const parties = document.parties
    .map((party) => slug(answers[party] ?? ""))
    .filter(Boolean);

  return [document.id, ...parties].join("-").concat(".pdf");
}
