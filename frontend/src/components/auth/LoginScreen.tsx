"use client";

/**
 * The way into the platform.
 *
 * There is no authentication yet: any email and password are accepted, nothing
 * is sent to the backend, and switching between "Sign in" and "Sign up" changes
 * only the wording. The screen exists so the shape of the product is right for
 * when real accounts land.
 */

import { useState, type FormEvent } from "react";

import { TextField } from "@/components/ui/Field";

const MODES = {
  signin: { tab: "Sign in", action: "Sign in", blurb: "Pick up where you left off." },
  signup: { tab: "Sign up", action: "Create account", blurb: "Start your first agreement." },
} as const;

type Mode = keyof typeof MODES;

interface LoginScreenProps {
  onSignIn: (email: string) => void;
}

export function LoginScreen({ onSignIn }: LoginScreenProps) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    // The only check worth making: the email becomes the name shown in the header.
    if (!email.trim()) {
      setError("Enter your email to continue.");
      return;
    }

    onSignIn(email.trim());
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-100 px-6 py-16 dark:bg-zinc-950">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-2xl font-semibold tracking-tight text-brand-navy dark:text-zinc-100">
            Prelegal
          </p>
          <p className="mt-1 text-sm text-brand-gray">
            Draft legal agreements from standard templates.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div
            role="tablist"
            aria-label="Account"
            className="mb-6 flex border-b border-zinc-200 dark:border-zinc-800"
          >
            {(Object.keys(MODES) as Mode[]).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                onClick={() => {
                  setMode(value);
                  setError(undefined);
                }}
                className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                  mode === value
                    ? "border-brand-blue text-brand-navy dark:text-zinc-100"
                    : "border-transparent text-brand-gray hover:text-brand-navy dark:hover:text-zinc-300"
                }`}
              >
                {MODES[value].tab}
              </button>
            ))}
          </div>

          <p className="mb-5 text-sm text-zinc-600 dark:text-zinc-400">{MODES[mode].blurb}</p>

          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <TextField
              label="Email"
              type="email"
              value={email}
              error={error}
              placeholder="you@company.com"
              onChange={(next) => {
                setEmail(next);
                setError(undefined);
              }}
            />
            <TextField
              label="Password"
              type="password"
              value={password}
              placeholder="••••••••"
              onChange={setPassword}
            />

            <button
              type="submit"
              className="mt-2 rounded-md bg-brand-purple px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-purple/90"
            >
              {MODES[mode].action}
            </button>
          </form>
        </div>

        <p className="mt-6 rounded-md border-l-2 border-brand-yellow bg-white px-4 py-3 text-xs leading-5 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
          Preview build — accounts are not set up yet, so any email and password will let you in.
        </p>
      </div>
    </div>
  );
}
