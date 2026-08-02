"use client";

/**
 * The signed-in workspace.
 *
 * Three panes over one document and one set of answers: the assistant works out
 * which agreement is needed and collects values by conversation, the form lets
 * any of them be corrected by hand, and the preview renders the result. Both
 * inputs write the same answers, and `isComplete()` alone decides when a PDF can
 * be produced — the assistant never makes that call.
 *
 * A document's fields and clauses are fetched once from the backend and cached,
 * so filling the preview stays local and instant while the parsing of templates
 * lives in exactly one place.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ChatPanel } from "@/components/ChatPanel";
import { DocumentForm } from "@/components/DocumentForm";
import { DocumentPicker } from "@/components/DocumentPicker";
import { DocumentPreview } from "@/components/DocumentPreview";
import { ApiError, fetchCatalogue, fetchDocument } from "@/lib/documents/api";
import { applyUpdates, carryOver, isComplete, missingFields } from "@/lib/documents/answers";
import { buildDocument, toFilename } from "@/lib/documents/render";
import {
  type Answers,
  type DocumentDetail,
  type DocumentSummary,
} from "@/lib/documents/types";
import { type Session } from "@/lib/session";

interface DocumentCreatorProps {
  session: Session;
  onSignOut: () => void;
}

export function DocumentCreator({ session, onSignOut }: DocumentCreatorProps) {
  const [catalogue, setCatalogue] = useState<DocumentSummary[]>([]);
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  /** Errors stay hidden until the first download attempt, so the form is not red on arrival. */
  const [showErrors, setShowErrors] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [loadError, setLoadError] = useState("");

  /** Fetched shapes, kept so switching back to a document is instant. */
  const cache = useRef(new Map<string, DocumentDetail>());

  useEffect(() => {
    const controller = new AbortController();

    fetchCatalogue(controller.signal)
      .then(setCatalogue)
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoadError(
          error instanceof ApiError ? error.message : "Could not load the document catalogue.",
        );
      });

    return () => controller.abort();
  }, []);

  /**
   * Switches document, keeping the answers the new one still has fields for.
   * Effective Date, Governing Law and the party names recur across most of these
   * agreements, so changing your mind should not restart the interview.
   */
  const selectDocument = useCallback(async (id: string) => {
    if (!id) return;

    let detail = cache.current.get(id);
    if (!detail) {
      try {
        detail = await fetchDocument(id);
        cache.current.set(id, detail);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoadError(
          error instanceof ApiError ? error.message : "Could not load that document type.",
        );
        return;
      }
    }

    const loaded = detail;
    setLoadError("");
    setShowErrors(false);
    setDocument((current) => (current?.id === loaded.id ? current : loaded));
    setAnswers((current) => carryOver(loaded, current));
  }, []);

  /**
   * Merges a turn against the latest state rather than a captured snapshot: a
   * turn takes a moment, and anything typed by hand while waiting must survive.
   */
  const handleTurn = useCallback(
    (documentType: string, updates: Answers) => {
      if (documentType && documentType !== document?.id) {
        void selectDocument(documentType);
        // The switched-to document's own fields are collected next turn, once the
        // response schema includes them.
        return;
      }

      if (!document) return;
      setAnswers((current) => applyUpdates(document, current, updates));
    },
    [document, selectDocument],
  );

  const blocks = useMemo(
    () => (document ? buildDocument(document, answers) : []),
    [document, answers],
  );
  const missing = useMemo(
    () => (document ? missingFields(document, answers) : []),
    [document, answers],
  );

  async function handleDownload() {
    if (!document) return;

    if (!isComplete(document, answers)) {
      setShowErrors(true);
      return;
    }

    setIsDownloading(true);
    try {
      // Imported on demand so jsPDF stays out of the initial bundle.
      const { downloadPdf } = await import("@/lib/documents/pdf");
      downloadPdf(blocks, toFilename(document, answers), document.name);
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col bg-zinc-100 dark:bg-zinc-950">
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/80 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/80">
        <div className="mx-auto flex w-full max-w-[100rem] items-center justify-between gap-4 px-6 py-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-brand-navy dark:text-zinc-100">
              Prelegal
            </p>
            <h1 className="truncate text-xs text-brand-gray">
              {document ? document.name : "Choose a document to get started"}
            </h1>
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
              disabled={isDownloading || !document}
              className="rounded-full bg-brand-purple px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-purple/90 disabled:opacity-40"
            >
              {isDownloading ? "Preparing…" : "Download PDF"}
            </button>
          </div>
        </div>
      </header>

      {/*
        At xl the three panes sit side by side. Below that the preview drops under
        the two input panes, which is the right priority on a narrow screen: you
        are still answering questions, not reading the result.
      */}
      <main className="mx-auto grid w-full max-w-[100rem] flex-1 gap-8 px-6 py-10 lg:grid-cols-2 xl:grid-cols-[minmax(0,24rem)_minmax(0,22rem)_minmax(0,1fr)]">
        {/* An explicit height, not a max: the panel's own `h-full` needs something
            to resolve against before it can fill the column. */}
        <section className="xl:sticky xl:top-24 xl:h-[calc(100vh-8rem)]">
          <ChatPanel documentType={document?.id ?? ""} answers={answers} onTurn={handleTurn} />
        </section>

        <section className="flex flex-col gap-5">
          <DocumentPicker
            catalogue={catalogue}
            selectedId={document?.id ?? ""}
            onSelect={(id) => void selectDocument(id)}
          />

          {loadError && (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
            >
              {loadError}
            </p>
          )}

          {document ? (
            <>
              {showErrors && missing.length > 0 && (
                <p
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                >
                  {missing.length === 1
                    ? "One field still needs attention before you can download."
                    : `${missing.length} fields still need attention before you can download.`}
                </p>
              )}

              <DocumentForm
                document={document}
                answers={answers}
                errors={showErrors ? new Set(missing) : new Set()}
                onChange={setAnswers}
              />
            </>
          ) : (
            <p className="text-sm text-brand-gray">
              Tell the assistant what you are trying to do, or pick a document above. Its fields
              will appear here as they are filled in.
            </p>
          )}

          <p className="border-t border-zinc-200 pt-5 text-xs leading-5 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            Prelegal generates a draft from a standard template. It is not legal advice — have a
            qualified lawyer review any agreement before you sign it.
          </p>
        </section>

        <section className="lg:col-span-2 xl:sticky xl:top-24 xl:col-span-1 xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto">
          {document ? (
            <DocumentPreview blocks={blocks} label={`${document.name} preview`} />
          ) : (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-zinc-300 text-sm text-brand-gray dark:border-zinc-700">
              Your document will appear here.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
