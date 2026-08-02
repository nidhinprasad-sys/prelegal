"use client";

/** Labelled form controls with consistent styling, error display, and wiring for screen readers. */

import { useId, type ReactNode } from "react";

const CONTROL_CLASS =
  "w-full rounded-md border bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none " +
  "transition placeholder:text-zinc-400 focus:ring-2 focus:ring-zinc-900/10 " +
  "dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:ring-zinc-100/10";

const BORDER_CLASS = "border-zinc-300 focus:border-zinc-900 dark:border-zinc-700 dark:focus:border-zinc-300";
const ERROR_BORDER_CLASS = "border-red-500 focus:border-red-500 dark:border-red-500";

function controlClass(hasError: boolean): string {
  return `${CONTROL_CLASS} ${hasError ? ERROR_BORDER_CLASS : BORDER_CLASS}`;
}

interface FieldShellProps {
  label: string;
  controlId: string;
  errorId: string;
  error?: string;
  children: ReactNode;
}

function FieldShell({ label, controlId, errorId, error, children }: FieldShellProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={controlId}
        className="text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400"
      >
        {label}
      </label>
      {children}
      {error && (
        <p id={errorId} className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

/** Props shared by every control: the parts that differ per field. */
interface BaseFieldProps {
  label: string;
  value: string;
  error?: string;
  placeholder?: string;
  onChange: (value: string) => void;
}

export function TextField({
  label,
  value,
  error,
  placeholder,
  onChange,
  type = "text",
}: BaseFieldProps & { type?: "text" | "email" | "password" | "date" | "number" }) {
  const controlId = useId();
  const errorId = `${controlId}-error`;

  return (
    <FieldShell label={label} controlId={controlId} errorId={errorId} error={error}>
      <input
        id={controlId}
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={controlClass(Boolean(error))}
      />
    </FieldShell>
  );
}

export function TextAreaField({
  label,
  value,
  error,
  placeholder,
  onChange,
  rows = 3,
}: BaseFieldProps & { rows?: number }) {
  const controlId = useId();
  const errorId = `${controlId}-error`;

  return (
    <FieldShell label={label} controlId={controlId} errorId={errorId} error={error}>
      <textarea
        id={controlId}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`${controlClass(Boolean(error))} resize-y`}
      />
    </FieldShell>
  );
}

export function SelectField({
  label,
  value,
  error,
  onChange,
  options,
}: Omit<BaseFieldProps, "placeholder"> & { options: Record<string, string> }) {
  const controlId = useId();
  const errorId = `${controlId}-error`;

  return (
    <FieldShell label={label} controlId={controlId} errorId={errorId} error={error}>
      <select
        id={controlId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={controlClass(Boolean(error))}
      >
        {Object.entries(options).map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
