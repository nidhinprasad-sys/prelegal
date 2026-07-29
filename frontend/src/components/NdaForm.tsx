"use client";

/** The input side of the app: everything the NDA template needs from the user. */

import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import {
  ENTITY_TYPES,
  type EntityType,
  type FieldErrors,
  type NdaFormData,
  type Party,
} from "@/lib/nda/schema";

interface NdaFormProps {
  value: NdaFormData;
  errors: FieldErrors;
  onChange: (next: NdaFormData) => void;
}

function Fieldset({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</legend>
      {children}
    </fieldset>
  );
}

interface PartyFieldsetProps {
  title: string;
  /** Used to prefix error keys, e.g. `partyA`. */
  path: "partyA" | "partyB";
  party: Party;
  errors: FieldErrors;
  onChange: (next: Party) => void;
}

function PartyFieldset({ title, path, party, errors, onChange }: PartyFieldsetProps) {
  const update = <K extends keyof Party>(key: K, fieldValue: Party[K]) =>
    onChange({ ...party, [key]: fieldValue });

  return (
    <Fieldset title={title}>
      <TextField
        label="Legal name"
        value={party.name}
        error={errors[`${path}.name`]}
        placeholder="Acme Holdings, Inc."
        onChange={(next) => update("name", next)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Entity type"
          value={party.entityType}
          options={ENTITY_TYPES}
          onChange={(next) => update("entityType", next as EntityType)}
        />
        {/* An individual has no jurisdiction of incorporation, so the field is hidden entirely. */}
        {party.entityType !== "individual" && (
          <TextField
            label="Jurisdiction"
            value={party.jurisdiction}
            error={errors[`${path}.jurisdiction`]}
            placeholder="Delaware"
            onChange={(next) => update("jurisdiction", next)}
          />
        )}
      </div>
      <TextAreaField
        label="Address"
        value={party.address}
        error={errors[`${path}.address`]}
        placeholder="100 Market Street, San Francisco, CA 94105"
        rows={2}
        onChange={(next) => update("address", next)}
      />
    </Fieldset>
  );
}

export function NdaForm({ value, errors, onChange }: NdaFormProps) {
  const update = <K extends keyof NdaFormData>(key: K, fieldValue: NdaFormData[K]) =>
    onChange({ ...value, [key]: fieldValue });

  return (
    <form className="flex flex-col gap-8" onSubmit={(event) => event.preventDefault()}>
      <PartyFieldset
        title="First party"
        path="partyA"
        party={value.partyA}
        errors={errors}
        onChange={(next) => update("partyA", next)}
      />
      <PartyFieldset
        title="Second party"
        path="partyB"
        party={value.partyB}
        errors={errors}
        onChange={(next) => update("partyB", next)}
      />

      <Fieldset title="Agreement terms">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Effective date"
            type="date"
            value={value.effectiveDate}
            error={errors.effectiveDate}
            onChange={(next) => update("effectiveDate", next)}
          />
          <TextField
            label="Confidentiality term (years)"
            type="number"
            value={value.confidentialityTermYears}
            error={errors.confidentialityTermYears}
            onChange={(next) => update("confidentialityTermYears", next)}
          />
        </div>
        <TextAreaField
          label="Purpose of disclosure"
          value={value.purpose}
          error={errors.purpose}
          placeholder="a potential commercial partnership between the Parties"
          rows={2}
          onChange={(next) => update("purpose", next)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Governing law"
            value={value.governingLaw}
            error={errors.governingLaw}
            placeholder="the State of Delaware"
            onChange={(next) => update("governingLaw", next)}
          />
          <TextField
            label="Venue"
            value={value.venue}
            error={errors.venue}
            placeholder="Wilmington, Delaware"
            onChange={(next) => update("venue", next)}
          />
        </div>
      </Fieldset>
    </form>
  );
}
