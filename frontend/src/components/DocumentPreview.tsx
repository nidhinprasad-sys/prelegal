/**
 * The output side of the app: renders the document model as a sheet of paper.
 *
 * Consumes the same `Block[]` the PDF writer does, so the two can only ever
 * disagree about presentation, never about wording or clause numbers.
 */

import { Fragment } from "react";

import { type Block } from "@/lib/documents/types";

/** Global, so `split` keeps the bracketed markers as their own array entries. */
const PLACEHOLDER_SPLIT = /(\[[^\]]+\])/g;
/** Separate and non-global: a `/g` regex carries `lastIndex` between `test` calls. */
const IS_PLACEHOLDER = /^\[[^\]]+\]$/;

/** Indent per nesting level, matching the PDF writer's stepping. */
const LEVEL_INDENT_REM = 1.25;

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

export function DocumentPreview({ blocks, label }: { blocks: Block[]; label: string }) {
  return (
    <article
      // The sheet stays light in dark mode: it represents printed paper.
      className="mx-auto w-full max-w-[52rem] bg-white px-[8%] py-[7%] font-serif text-[0.9375rem] leading-7 text-zinc-900 shadow-lg ring-1 ring-zinc-200"
      aria-label={label}
    >
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "title":
            return (
              <h2
                key={index}
                className="mb-2 text-center text-xl font-semibold tracking-tight text-balance"
              >
                {block.text}
              </h2>
            );

          case "subtitle":
            return (
              <p
                key={index}
                className="mb-8 border-b border-zinc-200 pb-2 text-center text-xs font-semibold tracking-[0.2em] text-zinc-500 uppercase"
              >
                {block.text}
              </p>
            );

          case "paragraph":
            return (
              <p key={index} className={`mb-4 ${block.emphasis ? "mt-8 font-semibold" : ""}`}>
                {withPlaceholders(block.text)}
              </p>
            );

          case "fieldRow":
            return (
              <div key={index} className="mb-3 grid gap-1 sm:grid-cols-[13rem_minmax(0,1fr)]">
                <dt className="font-semibold">{block.label}</dt>
                <dd>{withPlaceholders(block.value)}</dd>
              </div>
            );

          case "clause":
            return (
              <section
                key={index}
                className={block.level === 0 ? "mt-6 mb-4" : "mb-3"}
                style={{ marginLeft: `${block.level * LEVEL_INDENT_REM}rem` }}
              >
                {block.heading ? (
                  <>
                    <h3 className="mb-1 font-semibold">
                      {block.number ? `${block.number}. ` : ""}
                      {block.heading}
                    </h3>
                    {block.text && <p>{withPlaceholders(block.text)}</p>}
                  </>
                ) : (
                  <p>
                    {block.number ? `${block.number}. ` : ""}
                    {withPlaceholders(block.text)}
                  </p>
                )}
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

          case "footnote":
            return (
              <p key={index} className="mt-10 border-t border-zinc-200 pt-4 text-xs text-zinc-500 italic">
                {block.text}
              </p>
            );
        }
      })}
    </article>
  );
}
