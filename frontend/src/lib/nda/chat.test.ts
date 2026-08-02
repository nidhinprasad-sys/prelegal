import { afterEach, describe, expect, it, vi } from "vitest";

import { applyUpdates, ChatError, postChat, toAnswers } from "./chat";
import { EMPTY_FORM, type NdaFormData } from "./schema";

const FILLED: NdaFormData = {
  ...EMPTY_FORM,
  partyA: {
    name: "Acme Holdings, Inc.",
    entityType: "corporation",
    jurisdiction: "Delaware",
    address: "100 Market Street, San Francisco, CA 94105",
  },
  purpose: "a potential commercial partnership between the Parties",
};

/** Stands in for a `fetch` that resolves with `body` at the given status. */
function respondWith(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  ) as unknown as typeof fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("toAnswers", () => {
  it("flattens the form into the API's field names", () => {
    expect(toAnswers(FILLED)).toMatchObject({
      party_a_name: "Acme Holdings, Inc.",
      party_a_entity_type: "corporation",
      party_a_jurisdiction: "Delaware",
      purpose: "a potential commercial partnership between the Parties",
    });
  });

  it("omits empty fields so the assistant sees them as unanswered", () => {
    const answers = toAnswers(EMPTY_FORM);

    expect(answers).not.toHaveProperty("party_a_name");
    expect(answers).not.toHaveProperty("venue");
    // The two fields the form seeds with house defaults are still sent.
    expect(answers.confidentiality_term_years).toBe("3");
    expect(answers.party_a_entity_type).toBe("corporation");
  });

  it("trims whitespace-only values away", () => {
    expect(toAnswers({ ...EMPTY_FORM, venue: "   " })).not.toHaveProperty("venue");
  });
});

describe("applyUpdates", () => {
  it("writes a nested party field", () => {
    const next = applyUpdates(EMPTY_FORM, { party_b_name: "Globex Corporation" });

    expect(next.partyB.name).toBe("Globex Corporation");
  });

  it("writes a top-level field", () => {
    const next = applyUpdates(EMPTY_FORM, { effective_date: "2026-08-02" });

    expect(next.effectiveDate).toBe("2026-08-02");
  });

  it("applies several fields at once", () => {
    const next = applyUpdates(EMPTY_FORM, {
      party_a_name: "Acme Holdings, Inc.",
      party_a_jurisdiction: "Delaware",
      governing_law: "the State of Delaware",
    });

    expect(next.partyA.name).toBe("Acme Holdings, Inc.");
    expect(next.partyA.jurisdiction).toBe("Delaware");
    expect(next.governingLaw).toBe("the State of Delaware");
  });

  it("leaves fields the turn did not mention alone", () => {
    const next = applyUpdates(FILLED, { venue: "Wilmington, Delaware" });

    expect(next.partyA).toEqual(FILLED.partyA);
    expect(next.purpose).toBe(FILLED.purpose);
  });

  it("does not mutate the form it was given", () => {
    applyUpdates(FILLED, { party_a_name: "Something Else, LLC" });

    expect(FILLED.partyA.name).toBe("Acme Holdings, Inc.");
  });

  it("accepts a known entity type", () => {
    expect(applyUpdates(EMPTY_FORM, { party_a_entity_type: "llc" }).partyA.entityType).toBe("llc");
  });

  it("ignores an entity type outside the four the document knows", () => {
    const next = applyUpdates(EMPTY_FORM, { party_a_entity_type: "sole trader" });

    expect(next.partyA.entityType).toBe("corporation");
  });

  it("ignores a field name it does not recognise", () => {
    const next = applyUpdates(EMPTY_FORM, { signing_bonus: "large" } as Record<string, string>);

    expect(next).toEqual(EMPTY_FORM);
  });

  it("returns the form unchanged for an empty update", () => {
    expect(applyUpdates(FILLED, {})).toBe(FILLED);
  });

  it("merges onto the form as it stands, so an edit made mid-turn survives", () => {
    // What `NdaCreator` does with a functional setState when a reply lands: the
    // user retyped the venue while the turn was in flight, and the turn only
    // learned the governing law.
    const editedWhileWaiting = { ...EMPTY_FORM, venue: "Wilmington, Delaware" };

    const next = applyUpdates(editedWhileWaiting, { governing_law: "the State of Delaware" });

    expect(next.venue).toBe("Wilmington, Delaware");
    expect(next.governingLaw).toBe("the State of Delaware");
  });
});

describe("postChat", () => {
  it("sends the transcript and the current answers", async () => {
    const fetchMock = respondWith({ reply: "Noted.", updates: {} });
    vi.stubGlobal("fetch", fetchMock);

    await postChat([{ role: "user", content: "hello" }], FILLED);

    const [url, init] = (fetchMock as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("/api/chat");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.messages).toEqual([{ role: "user", content: "hello" }]);
    expect(body.answers.party_a_name).toBe("Acme Holdings, Inc.");
  });

  it("returns the reply and updates", async () => {
    vi.stubGlobal(
      "fetch",
      respondWith({ reply: "Thanks.", updates: { venue: "Wilmington, Delaware" } }),
    );

    const turn = await postChat([{ role: "user", content: "hi" }], EMPTY_FORM);

    expect(turn.reply).toBe("Thanks.");
    expect(turn.updates).toEqual({ venue: "Wilmington, Delaware" });
  });

  it("surfaces the API's detail message when the assistant is unconfigured", async () => {
    vi.stubGlobal("fetch", respondWith({ detail: "…set OPENROUTER_API_KEY." }, 503));

    await expect(postChat([{ role: "user", content: "hi" }], EMPTY_FORM)).rejects.toThrow(
      /OPENROUTER_API_KEY/,
    );
  });

  it("falls back to the status code when there is no detail to show", async () => {
    vi.stubGlobal("fetch", respondWith({}, 500));

    await expect(postChat([{ role: "user", content: "hi" }], EMPTY_FORM)).rejects.toThrow(
      /error 500/,
    );
  });

  it("reports a network failure as something the user can act on", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(postChat([{ role: "user", content: "hi" }], EMPTY_FORM)).rejects.toBeInstanceOf(
      ChatError,
    );
  });

  it("tolerates a response missing its fields rather than throwing", async () => {
    vi.stubGlobal("fetch", respondWith({}));

    const turn = await postChat([{ role: "user", content: "hi" }], EMPTY_FORM);

    expect(turn).toEqual({ reply: "", updates: {} });
  });

  it("lets an abort propagate untouched so a cancelled turn is not shown as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("The operation was aborted.", "AbortError");
      }),
    );

    await expect(postChat([{ role: "user", content: "hi" }], EMPTY_FORM)).rejects.toBeInstanceOf(
      DOMException,
    );
  });
});
