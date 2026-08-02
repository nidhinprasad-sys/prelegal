import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, fetchCatalogue, fetchDocument, postChat } from "./api";

/**
 * Stands in for a `fetch` that resolves with `body` at the given status.
 *
 * Typed as `fetch` so the recorded calls carry its parameters — without that the
 * mock records an empty tuple and the assertions below cannot read the URL or
 * the request body.
 */
function respondWith(body: unknown, status = 200) {
  return vi.fn<typeof fetch>(async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchCatalogue", () => {
  it("returns the catalogue", async () => {
    vi.stubGlobal("fetch", respondWith([{ id: "mutual-nda", name: "Mutual NDA" }]));

    await expect(fetchCatalogue()).resolves.toHaveLength(1);
  });
});

describe("fetchDocument", () => {
  it("requests the document by id", async () => {
    const fetchMock = respondWith({ id: "mutual-nda" });
    vi.stubGlobal("fetch", fetchMock);

    await fetchDocument("mutual-nda");

    expect(fetchMock.mock.calls[0][0]).toBe("/api/documents/mutual-nda");
  });

  it("escapes an id so it cannot alter the path", async () => {
    const fetchMock = respondWith({});
    vi.stubGlobal("fetch", fetchMock);

    await fetchDocument("../secrets");

    expect(fetchMock.mock.calls[0][0]).toBe("/api/documents/..%2Fsecrets");
  });

  it("surfaces the API's detail message for an unknown document", async () => {
    vi.stubGlobal("fetch", respondWith({ detail: "Unknown document type: nope" }, 404));

    await expect(fetchDocument("nope")).rejects.toThrow(/Unknown document type/);
  });
});

describe("postChat", () => {
  it("sends the transcript, the document, and the answers", async () => {
    const fetchMock = respondWith({ reply: "ok", document_type: "mutual-nda", updates: {} });
    vi.stubGlobal("fetch", fetchMock);

    await postChat([{ role: "user", content: "hello" }], "mutual-nda", {
      "Governing Law": "Delaware",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/chat");
    const body = JSON.parse(init?.body as string);
    expect(body).toEqual({
      messages: [{ role: "user", content: "hello" }],
      document_type: "mutual-nda",
      answers: { "Governing Law": "Delaware" },
    });
  });

  it("maps the snake_case document type onto the client's shape", async () => {
    vi.stubGlobal(
      "fetch",
      respondWith({ reply: "An NDA fits.", document_type: "mutual-nda", updates: {} }),
    );

    const turn = await postChat([{ role: "user", content: "hi" }], "", {});

    expect(turn.documentType).toBe("mutual-nda");
  });

  it("keeps the current document when the response names none", async () => {
    vi.stubGlobal("fetch", respondWith({ reply: "Which state?" }));

    const turn = await postChat([{ role: "user", content: "hi" }], "mutual-nda", {});

    expect(turn.documentType).toBe("mutual-nda");
    expect(turn.updates).toEqual({});
  });

  it("surfaces the detail message when the assistant is unconfigured", async () => {
    vi.stubGlobal("fetch", respondWith({ detail: "…set OPENROUTER_API_KEY." }, 503));

    await expect(postChat([{ role: "user", content: "hi" }], "", {})).rejects.toThrow(
      /OPENROUTER_API_KEY/,
    );
  });

  it("falls back to the status code when there is no detail", async () => {
    vi.stubGlobal("fetch", respondWith({}, 500));

    await expect(postChat([{ role: "user", content: "hi" }], "", {})).rejects.toThrow(/error 500/);
  });

  it("reports a network failure as something the user can act on", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(postChat([{ role: "user", content: "hi" }], "", {})).rejects.toBeInstanceOf(
      ApiError,
    );
  });

  it("lets an abort propagate untouched so a cancelled turn is not shown as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("The operation was aborted.", "AbortError");
      }),
    );

    await expect(postChat([{ role: "user", content: "hi" }], "", {})).rejects.toBeInstanceOf(
      DOMException,
    );
  });
});
