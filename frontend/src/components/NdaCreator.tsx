"use client";

/** The signed-in workspace: the Mutual NDA form, its live preview, and the PDF download. */

import { useMemo, useState } from "react";

import { DocumentPreview } from "@/components/DocumentPreview";
import { NdaForm } from "@/components/NdaForm";
import { buildNdaDocument } from "@/lib/nda/document";
import { toFilename } from "@/lib/nda/format";
import { EMPTY_FORM, validate, type NdaFormData } from "@/lib/nda/schema";
import { type Session } from "@/lib/session";

interface NdaCreatorProps {
  session: Session;
  onSignOut: () => void;
}

export function NdaCreator({ session, onSignOut }: NdaCreatorProps) {
  const [data, setData] = useState<NdaFormData>(EMPTY_FORM);
  /** Errors stay hidden until the first download attempt, so the form is not red on arrival. */
  const [showErrors, setShowErrors] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const blocks = useMemo(() => buildNdaDocument(data), [data]);
  const errors = useMemo(() => validate(data), [data]);
  const errorCount = Object.keys(errors).length;

  async function handleDownload() {
    if (errorCount > 0) {
      setShowErrors(true);
      return;
    }

    setIsDownloading(true);
    try {
      // Imported on demand so jsPDF stays out of the initial bundle.
      const { downloadPdf } = await import("@/lib/nda/pdf");
      downloadPdf(blocks, toFilename(data.partyA.name, data.partyB.name));
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col bg-zinc-100 dark:bg-zinc-950">
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/80 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/80">
        <div className="mx-auto flex w-full max-w-[100rem] items-center justify-between gap-4 px-6 py-4">
          <div>
            <p className="text-sm font-semibold tracking-tight text-brand-navy dark:text-zinc-100">
              Prelegal
            </p>
            <h1 className="text-xs text-brand-gray">Mutual NDA creator</h1>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden text-xs text-brand-gray sm:inline" title={session.email}>
              {session.email}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="text-xs font-medium text-brand-blue transition-colors hover:text-brand-navy dark:hover:text-zinc-100"
            >
              Sign out
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              className="rounded-full bg-brand-purple px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-purple/90 disabled:opacity-60"
            >
              {isDownloading ? "Preparing…" : "Download PDF"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[100rem] flex-1 gap-10 px-6 py-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <section className="flex flex-col gap-6">
          {showErrors && errorCount > 0 && (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
            >
              {errorCount === 1
                ? "One field still needs attention before you can download."
                : `${errorCount} fields still need attention before you can download.`}
            </p>
          )}

          <NdaForm value={data} errors={showErrors ? errors : {}} onChange={setData} />

          <p className="border-t border-zinc-200 pt-6 text-xs leading-5 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            Prelegal generates a draft from a standard template. It is not legal advice — have a
            qualified lawyer review any agreement before you sign it.
          </p>
        </section>

        <section className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto">
          <DocumentPreview blocks={blocks} />
        </section>
      </main>
    </div>
  );
}
