"use client";

/**
 * The manual side of the app: one control per field of whatever document is
 * selected.
 *
 * The fields come from the backend rather than a hard-coded list, so a template
 * gaining a key term shows up here without a frontend change. Optional fields are
 * folded away — several agreements have a dozen of them, and burying the eight
 * that matter under liability-cap minutiae would make the form unreadable.
 */

import { TextAreaField } from "@/components/ui/Field";
import { partitionFields } from "@/lib/documents/answers";
import { type Answers, type DocumentDetail, type Field } from "@/lib/documents/types";

/** Fields whose answers run long enough to want more than one line. */
const TALL_FIELD_ROWS = 3;
const SHORT_FIELD_ROWS = 1;

/** Roughly, the fields that hold a sentence rather than a name or a date. */
function rowsFor(field: Field): number {
  return field.description.length > 90 ? TALL_FIELD_ROWS : SHORT_FIELD_ROWS;
}

interface DocumentFormProps {
  document: DocumentDetail;
  answers: Answers;
  /** Field names to mark as needing attention. */
  errors: Set<string>;
  onChange: (next: Answers) => void;
}

function FieldControl({
  field,
  value,
  invalid,
  onChange,
}: {
  field: Field;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <TextAreaField
      label={field.name}
      value={value}
      rows={rowsFor(field)}
      placeholder={field.description}
      error={invalid ? "This is needed before you can download." : undefined}
      onChange={onChange}
    />
  );
}

export function DocumentForm({ document, answers, errors, onChange }: DocumentFormProps) {
  const { required, optional } = partitionFields(document);

  const update = (name: string, value: string) => onChange({ ...answers, [name]: value });

  const controls = (fields: Field[]) =>
    fields.map((field) => (
      <FieldControl
        key={field.name}
        field={field}
        value={answers[field.name] ?? ""}
        invalid={errors.has(field.name)}
        onChange={(value) => update(field.name, value)}
      />
    ));

  return (
    <form className="flex flex-col gap-5" onSubmit={(event) => event.preventDefault()}>
      {controls(required)}

      {optional.length > 0 && (
        <details className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <summary className="cursor-pointer text-xs font-medium text-brand-blue">
            {optional.length} optional {optional.length === 1 ? "field" : "fields"}
          </summary>
          <div className="mt-4 flex flex-col gap-5">{controls(optional)}</div>
        </details>
      )}
    </form>
  );
}
