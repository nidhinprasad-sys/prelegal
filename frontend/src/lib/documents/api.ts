/**
 * Talking to the backend.
 *
 * The frontend is a static export served by the same FastAPI process, so every
 * request here is same-origin and relative — there is no base URL to configure.
 */

import { type Answers, type DocumentDetail, type DocumentSummary } from "./types";

/** Raised for anything that stops a request completing, carrying text fit to show the user. */
export class ApiError extends Error {}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatTurn {
  reply: string;
  /** The document in play after this turn. Empty while none has been chosen. */
  documentType: string;
  /** Only the fields this turn changed. */
  updates: Answers;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(path, init);
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ApiError("Could not reach the server. Check your connection and try again.");
  }

  if (!response.ok) {
    throw new ApiError(await readErrorDetail(response));
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError("The server sent back a response that could not be read.");
  }
}

/** FastAPI puts a human-readable message in `detail`; fall back to the status. */
async function readErrorDetail(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const detail = (body as { detail?: unknown } | null)?.detail;
    if (typeof detail === "string" && detail) return detail;
  } catch {
    // A proxy error page rather than the API's JSON.
  }

  return `The server is unavailable right now (error ${response.status}).`;
}

export function fetchCatalogue(signal?: AbortSignal): Promise<DocumentSummary[]> {
  return request<DocumentSummary[]>("/api/documents", { signal });
}

export function fetchDocument(id: string, signal?: AbortSignal): Promise<DocumentDetail> {
  return request<DocumentDetail>(`/api/documents/${encodeURIComponent(id)}`, { signal });
}

/** Sends one turn of the drafting conversation. */
export async function postChat(
  messages: ChatMessage[],
  documentType: string,
  answers: Answers,
  signal?: AbortSignal,
): Promise<ChatTurn> {
  const turn = await request<Partial<{ reply: string; document_type: string; updates: Answers }>>(
    "/api/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, document_type: documentType, answers }),
      signal,
    },
  );

  return {
    reply: typeof turn.reply === "string" ? turn.reply : "",
    documentType: typeof turn.document_type === "string" ? turn.document_type : documentType,
    updates: turn.updates && typeof turn.updates === "object" ? turn.updates : {},
  };
}
