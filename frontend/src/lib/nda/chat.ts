/**
 * The bridge between the drafting conversation and the form state.
 *
 * The API speaks a flat, snake_case field name for each answer — a shape the
 * model fills far more reliably than a nested object, and one where "this turn
 * learned nothing about party B" is unambiguous. The accessor table below is the
 * only place that knows how those names map onto `NdaFormData`.
 */

import { ENTITY_TYPES, type EntityType, type NdaFormData, type Party } from "./schema";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** Reads and writes one field of the form, given its flat API name. */
interface Accessor {
  get: (data: NdaFormData) => string;
  /** Returns `data` unchanged if the value is not usable for this field. */
  set: (data: NdaFormData, value: string) => NdaFormData;
}

type PartyKey = "partyA" | "partyB";
/** Every `Party` field except `entityType`, which is an enum rather than free text. */
type PartyTextKey = Exclude<keyof Party, "entityType">;
/** The `NdaFormData` fields that sit outside a party and hold plain strings. */
type TopLevelKey = Exclude<keyof NdaFormData, PartyKey>;

function partyText(key: PartyKey, field: PartyTextKey): Accessor {
  return {
    get: (data) => data[key][field],
    set: (data, value) => ({ ...data, [key]: { ...data[key], [field]: value } }),
  };
}

function partyEntityType(key: PartyKey): Accessor {
  return {
    get: (data) => data[key].entityType,
    set: (data, value) =>
      // The response schema constrains this to the four known types, but an
      // unrecognised one would render as a broken entity noun in the preview.
      value in ENTITY_TYPES
        ? { ...data, [key]: { ...data[key], entityType: value as EntityType } }
        : data,
  };
}

function topLevel(key: TopLevelKey): Accessor {
  return {
    get: (data) => data[key],
    set: (data, value) => ({ ...data, [key]: value }),
  };
}

const FIELDS = {
  party_a_name: partyText("partyA", "name"),
  party_a_entity_type: partyEntityType("partyA"),
  party_a_jurisdiction: partyText("partyA", "jurisdiction"),
  party_a_address: partyText("partyA", "address"),
  party_b_name: partyText("partyB", "name"),
  party_b_entity_type: partyEntityType("partyB"),
  party_b_jurisdiction: partyText("partyB", "jurisdiction"),
  party_b_address: partyText("partyB", "address"),
  effective_date: topLevel("effectiveDate"),
  purpose: topLevel("purpose"),
  confidentiality_term_years: topLevel("confidentialityTermYears"),
  governing_law: topLevel("governingLaw"),
  venue: topLevel("venue"),
} as const satisfies Record<string, Accessor>;

/** A flat API field name, e.g. `"party_a_name"`. */
export type FieldName = keyof typeof FIELDS;

/** The fields one turn established. Absent keys were not discussed. */
export type FieldUpdates = Partial<Record<FieldName, string>>;

const FIELD_NAMES = Object.keys(FIELDS) as FieldName[];

/** Flattens the form into the shape the API expects, dropping empty values. */
export function toAnswers(data: NdaFormData): Record<string, string> {
  const answers: Record<string, string> = {};

  for (const name of FIELD_NAMES) {
    const value = FIELDS[name].get(data).trim();
    if (value) answers[name] = value;
  }

  return answers;
}

/** Folds a turn's updates into the form, ignoring names it does not recognise. */
export function applyUpdates(data: NdaFormData, updates: FieldUpdates): NdaFormData {
  let next = data;

  for (const [name, value] of Object.entries(updates)) {
    const accessor = FIELDS[name as FieldName];
    if (accessor && typeof value === "string") {
      next = accessor.set(next, value);
    }
  }

  return next;
}

export interface ChatTurn {
  reply: string;
  updates: FieldUpdates;
}

/** Raised for anything that stops a turn completing, carrying text fit to show the user. */
export class ChatError extends Error {}

/**
 * Sends one turn to the backend.
 *
 * The frontend is a static export served by the same FastAPI process, so this is
 * a same-origin relative request with no base URL to configure.
 */
export async function postChat(
  messages: ChatMessage[],
  data: NdaFormData,
  signal?: AbortSignal,
): Promise<ChatTurn> {
  let response: Response;

  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, answers: toAnswers(data) }),
      signal,
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ChatError("Could not reach the assistant. Check your connection and try again.");
  }

  if (!response.ok) {
    throw new ChatError(await readErrorDetail(response));
  }

  const turn: unknown = await response.json().catch(() => null);
  if (!turn || typeof turn !== "object") {
    throw new ChatError("The assistant sent back a response that could not be read.");
  }

  const { reply, updates } = turn as Partial<ChatTurn>;

  return {
    reply: typeof reply === "string" ? reply : "",
    updates: updates && typeof updates === "object" ? updates : {},
  };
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

  return `The assistant is unavailable right now (error ${response.status}).`;
}
