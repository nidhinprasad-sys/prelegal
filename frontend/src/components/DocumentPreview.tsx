/**
 * The output side of the app: renders the document model as a sheet of paper.
 *
 * Consumes the same `Block[]` the PDF writer does, so the two can only ever
 * disagree about presentation, never about wording or clause numbers.
 */

import { Fragment } from "react";

import { type Block } from "@/lib/nda/types";

/** Global, so `split` keeps the bracketed markers as their own array entries. */
const PLACEHOLDER_SPLIT = /(\[[^\]]+\])/g;
/** Separate and non-global: a `/g` regex carries `lastIndex` between `test` calls. */
const IS_PLACEHOLDER = /^\[[^\]]+\]$/;

/** Highlights `[Unfilled Field]` markers so gaps are obvious at a glance. */
function withPlaceholders(text: string) {
  return text.split(PLACEHOLDER_SPLIT).map((part, index) =>
    IS_PLACEHOLDER.test(part) ? (
      <span
        key={index}
        // No horizontal padding: it would open a visible gap before following punctuation.
        className="rounded-sm bg-amber-100 text-amber-900 ring-1 ring-amber-200 ring-inset"
      >
        {part}
      </span>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

function SignatureColumn({ entityName }: { entityName: string }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[0.8125rem] font-semibold tracking-wide uppercase">
        {withPlaceholders(entityName)}
      </p>
      {["By:", "Name:", "Title:", "Date:"].map((label) => (
        <div key={label} className="flex items-end gap-2">
          <span className="shrink-0">{label}</span>
          <span className="h-4 flex-1 border-b border-zinc-400" />
        </div>
      ))}
    </div>
  );
}

export function DocumentPreview({ blocks }: { blocks: Block[] }) {
  return (
    <article
      // The sheet stays light in dark mode: it represents printed paper.
      className="mx-auto w-full max-w-[52rem] bg-white px-[8%] py-[7%] font-serif text-[0.9375rem] leading-7 text-zinc-900 shadow-lg ring-1 ring-zinc-200"
      aria-label="Mutual NDA preview"
    >
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "title":
            return (
              <h2
                key={index}
                className="mb-8 text-center text-xl font-semibold tracking-tight text-balance"
              >
                {block.text}
              </h2>
            );

          case "paragraph":
            return (
              <p
                key={index}
                className={`mb-4 ${block.emphasis ? "mt-8 font-semibold" : ""}`}
              >
                {withPlaceholders(block.text)}
              </p>
            );

          case "clause":
            return (
              <section key={index} className="mb-6">
                <h3 className="mb-2 font-semibold">
                  {block.number}. {block.heading}
                </h3>
                {block.body.map((paragraph, bodyIndex) => (
                  <p key={bodyIndex} className="mb-3 last:mb-0">
                    {withPlaceholders(paragraph)}
                  </p>
                ))}
              </section>
            );

          case "signatures":
            return (
              <div key={index} className="mt-10 grid gap-10 sm:grid-cols-2">
                {block.parties.map((party, partyIndex) => (
                  <SignatureColumn key={partyIndex} entityName={party.entityName} />
                ))}
              </div>
            );
        }
      })}
    </article>
  );
}
