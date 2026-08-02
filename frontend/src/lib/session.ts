"use client";

/**
 * Placeholder session handling.
 *
 * The platform ships without authentication for now: the login screen accepts
 * any credentials, and the "session" is just the email kept in `localStorage`
 * so a reload does not bounce the user back to the login screen. Nothing here
 * is a security boundary — real sign-in replaces this wholesale.
 *
 * `localStorage` is an external store rather than React state, so it is read
 * through `useSyncExternalStore`. That keeps the prerendered HTML and the first
 * client render in agreement without an effect that writes state on mount.
 */

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "prelegal.session";

export interface Session {
  email: string;
}

/** A session, `null` when signed out, or `undefined` before storage is readable. */
export type SessionState = Session | null | undefined;

const listeners = new Set<() => void>();

/**
 * The parsed session, kept alongside the raw string it came from.
 * `getSnapshot` must return a stable reference while storage is unchanged, or
 * React re-renders forever.
 */
let cache: { raw: string | null; session: Session | null } = { raw: null, session: null };

function parse(raw: string | null): Session | null {
  if (!raw) return null;

  try {
    const value: unknown = JSON.parse(raw);
    const email = (value as Session | null)?.email;
    return typeof email === "string" && email.length > 0 ? { email } : null;
  } catch {
    // A hand-edited or truncated value: treat as signed out.
    return null;
  }
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Private browsing or storage disabled by policy.
    return null;
  }
}

function getSnapshot(): SessionState {
  const raw = readRaw();
  if (raw !== cache.raw) {
    cache = { raw, session: parse(raw) };
  }
  return cache.session;
}

/** The page is prerendered at build time, where no browser storage exists yet. */
function getServerSnapshot(): SessionState {
  return undefined;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Keeps other tabs of the same app in step.
  window.addEventListener("storage", listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function notify(): void {
  for (const listener of listeners) listener();
}

/** Subscribes a component to the stored session. */
export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function signIn(email: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ email }));
  } catch {
    // The session is a convenience, not a requirement — carry on without it.
  }
  notify();
}

export function signOut(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored to begin with.
  }
  notify();
}
