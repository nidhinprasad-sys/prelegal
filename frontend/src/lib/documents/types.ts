/**
 * The document model, and the wire types it is built from.
 *
 * The backend parses each template once and sends its clauses down with the
 * fill-in points left as slots. Filling happens here so the preview can update on
 * every keystroke without a round trip, and so the same filled blocks feed both
 * the on-screen preview and the PDF writer.
 */

/** A run of fixed prose, or a value to substitute into it. */
export type Segment =
  | { kind: "text"; value: string }
  /** `value` is the field name, e.g. `Governing Law`. */
  | { kind: "slot"; value: string };

export interface Clause {
  /** Composed from the template's own numbering, e.g. `1`, `1.2`, `1.2.a`. */
  number: string;
  /** Nesting depth, 0 for a top-level section. */
  level: number;
  heading: string;
  body: Segment[];
}

export interface Field {
  /** The key term as the template spells it. Also the key its answer is stored under. */
  name: string;
  description: string;
  required: boolean;
}

/** A catalogue entry: enough to choose a document, not to fill one in. */
export interface DocumentSummary {
  id: string;
  name: string;
  description: string;
  /** Empty for standalone agreements; otherwise the document this supplements. */
  supplements: string;
}

/** Everything needed to render and fill one document. */
export interface DocumentDetail extends DocumentSummary {
  /** Reproduced in the rendered document to satisfy CC BY 4.0. */
  attribution: string;
  fields: Field[];
  /** Field names of the signing parties, in cover-page order. */
  parties: string[];
  clauses: Clause[];
}

/** Answers keyed by field name. */
export type Answers = Record<string, string>;

/** The rendering-agnostic document model, consumed by the preview and the PDF writer. */
export type Block =
  /** The centred document title. */
  | { kind: "title"; text: string }
  /** A section break within the document, e.g. "Standard Terms". */
  | { kind: "subtitle"; text: string }
  /** Body prose outside any numbered clause. */
  | { kind: "paragraph"; text: string; emphasis?: boolean }
  /** One filled-in value on the cover page. */
  | { kind: "fieldRow"; label: string; value: string; filled: boolean }
  /** A numbered clause of the Standard Terms. */
  | { kind: "clause"; number: string; level: number; heading: string; text: string }
  /** The execution block, laid out as one column per party. */
  | { kind: "signatures"; parties: { entityName: string }[] }
  /** Small print at the end — the licence attribution. */
  | { kind: "footnote"; text: string };
