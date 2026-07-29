/**
 * The rendering-agnostic document model.
 *
 * `buildNdaDocument` turns form data into an ordered list of `Block`s with
 * clause numbers already resolved. Both renderers — the on-screen preview
 * (`DocumentPreview`) and the PDF writer (`lib/nda/pdf`) — consume this same
 * list, so clause text and numbering exist in exactly one place.
 */

/** A single "By / Name / Title / Date" execution block. */
export interface SignatureBlock {
  /** The party's legal name, rendered above the signature lines. */
  entityName: string;
}

export type Block =
  /** The centred document title. */
  | { kind: "title"; text: string }
  /** Body prose that sits outside any numbered clause. */
  | { kind: "paragraph"; text: string; emphasis?: boolean }
  /** A numbered clause: a bold heading followed by one or more paragraphs. */
  | { kind: "clause"; number: number; heading: string; body: string[] }
  /** The execution block, laid out as one column per party. */
  | { kind: "signatures"; parties: SignatureBlock[] };
