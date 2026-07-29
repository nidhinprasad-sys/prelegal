/** Shape, defaults, and validation for the Mutual NDA form. */

export const ENTITY_TYPES = {
  corporation: "Corporation",
  llc: "Limited liability company",
  partnership: "Partnership",
  individual: "Individual",
} as const;

export type EntityType = keyof typeof ENTITY_TYPES;

export interface Party {
  name: string;
  entityType: EntityType;
  /** State or country of incorporation. Unused for individuals. */
  jurisdiction: string;
  address: string;
}

export interface NdaFormData {
  partyA: Party;
  partyB: Party;
  /** ISO `YYYY-MM-DD`, as produced by `<input type="date">`. */
  effectiveDate: string;
  purpose: string;
  /** Years the confidentiality obligations survive. Kept as a string to match the input value. */
  confidentialityTermYears: string;
  governingLaw: string;
  venue: string;
}

/**
 * `effectiveDate` deliberately starts empty rather than defaulting to today:
 * deriving it from `new Date()` would produce different markup on the server
 * and the client and trip a hydration mismatch. Empty fields render as visible
 * placeholders, so the preview stays readable until the user fills them in.
 */
export const EMPTY_FORM: NdaFormData = {
  partyA: { name: "", entityType: "corporation", jurisdiction: "", address: "" },
  partyB: { name: "", entityType: "corporation", jurisdiction: "", address: "" },
  effectiveDate: "",
  purpose: "",
  confidentialityTermYears: "3",
  governingLaw: "",
  venue: "",
};

/** Dotted paths into `NdaFormData`, e.g. `"partyA.name"`. */
export type FieldPath =
  | `party${"A" | "B"}.${keyof Party}`
  | "effectiveDate"
  | "purpose"
  | "confidentialityTermYears"
  | "governingLaw"
  | "venue";

export type FieldErrors = Partial<Record<FieldPath, string>>;

const MAX_TERM_YEARS = 50;

/** Returns a message for every field that blocks producing a signable document. */
export function validate(data: NdaFormData): FieldErrors {
  const errors: FieldErrors = {};

  for (const key of ["A", "B"] as const) {
    const party = key === "A" ? data.partyA : data.partyB;
    if (!party.name.trim()) {
      errors[`party${key}.name`] = "Enter the party's full legal name.";
    }
    if (!party.address.trim()) {
      errors[`party${key}.address`] = "Enter the party's address.";
    }
    // Individuals have no jurisdiction of incorporation, so it is only required for entities.
    if (party.entityType !== "individual" && !party.jurisdiction.trim()) {
      errors[`party${key}.jurisdiction`] = "Enter the state or country of incorporation.";
    }
  }

  if (!data.effectiveDate) {
    errors.effectiveDate = "Choose the effective date.";
  }
  if (!data.purpose.trim()) {
    errors.purpose = "Describe why the parties are exchanging information.";
  }
  if (!data.governingLaw.trim()) {
    errors.governingLaw = "Enter the governing law.";
  }
  if (!data.venue.trim()) {
    errors.venue = "Enter the courts that will hear disputes.";
  }

  const term = Number(data.confidentialityTermYears);
  if (!Number.isInteger(term) || term < 1 || term > MAX_TERM_YEARS) {
    errors.confidentialityTermYears = `Enter a whole number of years between 1 and ${MAX_TERM_YEARS}.`;
  }

  return errors;
}
