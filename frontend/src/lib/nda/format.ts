/** Formatting helpers shared by the document builder and the UI. */

import { type Party } from "./schema";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Wraps an unfilled value in brackets so the preview always reads as a
 * document rather than collapsing into gaps while the user types.
 */
export function orPlaceholder(value: string, label: string): string {
  return value.trim() || `[${label}]`;
}

/**
 * Formats an ISO `YYYY-MM-DD` date as e.g. `July 29, 2026`.
 *
 * The string is split by hand rather than passed to `new Date()`, which parses
 * date-only strings as UTC midnight and would shift the day backwards for
 * anyone west of Greenwich.
 */
export function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return "[Effective Date]";

  const [, year, month, day] = match;
  const monthName = MONTHS[Number(month) - 1];
  if (!monthName) return "[Effective Date]";

  return `${monthName} ${Number(day)}, ${year}`;
}

/** Picks "a" or "an" based on how the following word starts. */
function indefiniteArticle(word: string): string {
  return /^[aeiou]/i.test(word.trim()) ? "an" : "a";
}

/**
 * Builds the parenthetical that introduces a party in the preamble, e.g.
 * `Acme, Inc., a Delaware corporation, with its principal place of business at 1 Main St`.
 */
export function describeParty(party: Party, fallbackLabel: string): string {
  const name = orPlaceholder(party.name, `${fallbackLabel} Name`);
  const address = orPlaceholder(party.address, `${fallbackLabel} Address`);

  if (party.entityType === "individual") {
    return `${name}, an individual residing at ${address}`;
  }

  const entityNoun = {
    corporation: "corporation",
    llc: "limited liability company",
    partnership: "partnership",
  }[party.entityType];

  const jurisdiction = orPlaceholder(party.jurisdiction, `${fallbackLabel} Jurisdiction`);
  const article = indefiniteArticle(jurisdiction);

  return `${name}, ${article} ${jurisdiction} ${entityNoun}, with its principal place of business at ${address}`;
}

/**
 * Renders the confidentiality term as e.g. `3 years`, `1 year`, or
 * `[Term] years` when the field is still empty.
 */
export function formatYears(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "[Term] years";
  return `${trimmed} ${trimmed === "1" ? "year" : "years"}`;
}

/** Turns a document title and party names into a safe download filename. */
export function toFilename(partyAName: string, partyBName: string): string {
  const slug = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const parts = [slug(partyAName), slug(partyBName)].filter(Boolean);
  return parts.length === 2 ? `mutual-nda-${parts[0]}-${parts[1]}.pdf` : "mutual-nda.pdf";
}
