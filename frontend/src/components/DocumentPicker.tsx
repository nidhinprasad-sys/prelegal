"use client";

/**
 * Direct selection of a document type.
 *
 * The chat is the intended way in — most people describe a situation rather than
 * name a template — but someone who already knows what they want should not have
 * to ask for it in prose.
 */

import { SelectField } from "@/components/ui/Field";
import { type DocumentSummary } from "@/lib/documents/types";

interface DocumentPickerProps {
  catalogue: DocumentSummary[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export function DocumentPicker({ catalogue, selectedId, onSelect }: DocumentPickerProps) {
  if (catalogue.length === 0) return null;

  const options: Record<string, string> = { "": "Choose a document…" };
  for (const entry of catalogue) {
    // Addenda are marked in the list so it is clear they attach to something else.
    options[entry.id] = entry.supplements ? `${entry.name} (addendum)` : entry.name;
  }

  const selected = catalogue.find((entry) => entry.id === selectedId);

  return (
    <div className="flex flex-col gap-2">
      <SelectField label="Document" value={selectedId} options={options} onChange={onSelect} />
      {selected && <p className="text-xs leading-5 text-brand-gray">{selected.description}</p>}
    </div>
  );
}
