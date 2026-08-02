"use client";

/** The drafting conversation: the assistant asks, the user answers, the form fills in. */

import { useEffect, useRef, useState, type FormEvent } from "react";

import { ChatError, postChat, type ChatMessage, type FieldUpdates } from "@/lib/nda/chat";
import { type NdaFormData } from "@/lib/nda/schema";

/**
 * Shown before the first turn so the panel opens with something to answer.
 * It is a constant rather than a round trip: the opening question never depends
 * on anything the model knows.
 */
const OPENING_MESSAGE =
  "Hi — I'll help you draft a Mutual NDA. Tell me about the two companies signing it and " +
  "why they're sharing information, and I'll fill in the document as we go. " +
  "Who's the first party?";

/** Matches `MAX_MESSAGE_LENGTH` on the API, so an overlong paste is trimmed rather than rejected. */
const MAX_MESSAGE_LENGTH = 4000;

/** `error` is local to the transcript: it is displayed but never sent back to the model. */
type DisplayMessage = ChatMessage | { role: "error"; content: string };

const BUBBLE_CLASS: Record<DisplayMessage["role"], string> = {
  assistant: "bg-white text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200",
  user: "bg-brand-blue text-white",
  error:
    "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-300 dark:ring-red-900",
};

interface ChatPanelProps {
  /** Read at send time and sent up so the assistant knows what it already has. */
  data: NdaFormData;
  /**
   * Reports what a turn learned. Deliberately not a whole new `NdaFormData`: a
   * turn is in flight across an await, and the caller must merge into the
   * form as it stands when the reply lands, not as it stood when the user hit
   * send — otherwise a field edited by hand in the meantime is overwritten.
   */
  onUpdates: (updates: FieldUpdates) => void;
}

export function ChatPanel({ data, onUpdates }: ChatPanelProps) {
  const [messages, setMessages] = useState<DisplayMessage[]>([
    { role: "assistant", content: OPENING_MESSAGE },
  ]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);

  const transcriptRef = useRef<HTMLDivElement>(null);

  // Keeps the newest message in view as the conversation grows.
  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript) transcript.scrollTop = transcript.scrollHeight;
  }, [messages, isSending]);

  async function send() {
    const content = input.trim();
    if (!content || isSending) return;

    const sent: DisplayMessage[] = [...messages, { role: "user", content }];
    setMessages(sent);
    setInput("");
    setIsSending(true);

    try {
      // Errors are shown to the user but are not part of what the model has said,
      // so they are stripped before the transcript goes back up.
      const history = sent.filter((message): message is ChatMessage => message.role !== "error");
      const turn = await postChat(history, data);

      onUpdates(turn.updates);
      setMessages([...sent, { role: "assistant", content: turn.reply }]);
    } catch (error) {
      const content =
        error instanceof ChatError ? error.message : "Something went wrong. Please try again.";
      setMessages([...sent, { role: "error", content }]);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="flex h-full min-h-[32rem] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-brand-navy dark:text-zinc-100">Draft with AI</h2>
        <p className="text-xs text-brand-gray">Answer in your own words — the form fills itself in.</p>
      </div>

      <div
        ref={transcriptRef}
        // `log` rather than `alert`: replies are appended in order and should be
        // announced without interrupting whatever the user is typing.
        role="log"
        aria-live="polite"
        aria-busy={isSending}
        className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
      >
        {messages.map((message, index) => (
          <div
            // Messages are only ever appended, so the index is a stable identity.
            key={index}
            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
              message.role === "user" ? "self-end" : "self-start"
            } ${BUBBLE_CLASS[message.role]}`}
          >
            {message.content}
          </div>
        ))}

        {isSending && (
          <p className="self-start px-1 text-xs text-brand-gray">Thinking…</p>
        )}
      </div>

      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void send();
        }}
        className="flex items-end gap-2 border-t border-zinc-200 p-3 dark:border-zinc-800"
      >
        <label htmlFor="chat-input" className="sr-only">
          Message the drafting assistant
        </label>
        <textarea
          id="chat-input"
          rows={2}
          value={input}
          maxLength={MAX_MESSAGE_LENGTH}
          disabled={isSending}
          placeholder="Acme Holdings, Inc., a Delaware corporation…"
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            // Enter sends, Shift+Enter breaks the line — the convention every
            // chat UI has trained users to expect.
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          className="min-h-[3rem] flex-1 resize-none rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none transition placeholder:text-zinc-400 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          className="rounded-lg bg-brand-purple px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-purple/90 disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}
