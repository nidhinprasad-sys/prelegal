# Prelegal — frontend

Next.js application for drafting legal agreements. Currently implements the
**Mutual NDA creator** ([PL-3](https://nidhinprasad.atlassian.net/browse/PL-3)):
fill in a form, watch the agreement update live, and download it as a PDF.

## Getting started

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

Other scripts: `npm run build`, `npm run start`, `npm run lint`.

## How it works

Everything runs in the browser — no form data is sent to a server.

```
src/lib/nda/          framework-free document logic
  schema.ts           form shape, defaults, validation
  document.ts         clause wording and numbering  ← single source of truth
  types.ts            the Block union the renderers consume
  format.ts           date, party-description, and filename formatting
  pdf.ts              Block[] → PDF (jsPDF, loaded on demand)

src/components/
  NdaForm.tsx         the input side
  DocumentPreview.tsx Block[] → styled HTML
  ui/Field.tsx        labelled inputs with validation display
```

`document.ts` produces an ordered list of `Block`s with clause numbers already
resolved. The preview and the PDF writer are both thin adapters over that same
list, so they cannot disagree about wording or numbering. `document.ts` imports
neither React nor jsPDF, which keeps it portable if document assembly later
moves to a backend service.

## Notes

- The PDF uses jsPDF's built-in Times family, so the output is real selectable
  text with no embedded font files.
- Unfilled fields render as highlighted `[Placeholders]` so the preview always
  reads as a document.
- Output is a draft from a standard template, not legal advice.
