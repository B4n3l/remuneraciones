# Proposal: Finiquito Documental (v1)

## Intent
The worker file has a placeholder "Generar Finiquito" button with no handler and a `FINIQUITO` document enum value that is never produced. Accountants need to issue a legally-shaped finiquito PDF today, capturing an itemized "Detalle a Pagar" and the causal, but the payroll engine does not (yet) compute severance. Deliver a **pure documental** v1: the accountant types every amount; the system stores the finiquito, renders the legal PDF, and lists it for download — no legal/calculation engine.

## Scope

### In Scope
- Manual capture of an itemized "Detalle a Pagar" table; every amount editable; negatives allowed for discounts. The system does NOT compute legal tope/recargo/indemnización in v1.
- Causal de Finiquito selection from the real Chilean list: Art. 159, 160, 161, 161 bis, 171 (article-level groups; the full official sub-causal enumeration the user provided is carried verbatim into the spec).
- Header fields: Fuente (default 20), Fecha, Inicio Contrato, Fin Contrato, Lugar Prestación Servicios (max 200), Información de Pagos (max 200), Forma Pago / Tipo Cuenta / N° Cuenta / Banco, Justificación Causal (max 500), Información Adicional (max 2500), Retención Judicial, Representante legal.
- Item rows: `DJ 1887` flag, Tributación flag (Tributable / No tributable), Descripción, Monto.
- Computed `$ Total Finiquito` = sum of item amounts.
- Footer: Forma de Pago, N° Cheque o Cuotas, Cantidad liquidaciones adjuntas.
- Generate a legal PDF, upload it, and list generated finiquitos with download — reusing the existing Vacaciones/document pattern.
- Manual SQL migration + schema/zod/UI wiring.

### Out of Scope
- Automatic legal calculation: tope 90 UF, 11 años, mes de aviso previo, recargo, indemnización legal.
- Tax engine (Impuesto Único, retenciones) and AFC/retention logic.
- Retroactive regeneration of past finiquitos.
- Digital signature / legal filing / DT integration.

## Capabilities

### New Capabilities
- `finiquito-documental`: capture, persistence, PDF rendering, and listing/download of a finiquito for a worker.

### Modified Capabilities
- None — `openspec/specs/` currently holds only `previred-api` and `indicadores-sync`; this adds a new full spec.

## Approach
- **Reuse the established document pipeline.** UI form → POST `/api/workers/[id]/documents/generate` with `type: "FINIQUITO"` → `pdf(<FiniquitoTemplate/>).toBlob()` → `uploadWorkerDocument` (bucket `worker-documents`, `lib/storage.ts`) → persist a row → signed-URL download route. This mirrors `Vacaciones.tsx` → `generate/route.tsx` → `/vacations/[vacationId]/download`.
- **Keep route handlers thin, logic in `lib/`.** Causales catalog + zod schemas + `$ Total Finiquito` computation live in `lib/finiquito/`; the PDF template in `lib/pdf/finiquito-template.tsx`; the route only orchestrates (per `openspec/config.yaml` design rules).
- **Auth parity.** Follow the existing pattern: `auth()` → 401, then `userCompany.findFirst` → 403 unless SUPER_ADMIN, zod validation, `params` as Promises (Next 16). NOTE: the current `documents/generate` route only checks session; the new download route MUST enforce the company check (matches the IDOR fix recorded in `docs/ROADMAP.md`, 2026-08-10).

### Resolved design questions
1. **Data model — layering over `DocumentoTrabajador`: RECOMMENDED.** Add a dedicated `Finiquito` table (causal, header fields, total, `comprobantePath`) with child `FiniquitoItem` rows (DJ 1887, tributación, descripción, monto), AND create the usual `DocumentoTrabajador(tipo=FINIQUITO)` row for the file. This is exactly the Vacacion precedent (domain row + document row with `comprobantePath`), keeps items queryable/reportable, and avoids an opaque JSON blob. Rejected alternative: reuse `DocumentoTrabajador(tipo=FINIQUITO)` alone with a JSON payload — lighter (zero new tables) but unqueryable and drifts from the domain-table pattern.
2. **Endpoint — extend the polymorphic route: RECOMMENDED.** Add a `FINIQUITO` branch to `/api/workers/[id]/documents/generate` (consistent with CONTRATO/VACACIONES/ANEXO) rather than a parallel `/api/workers/[id]/finiquitos` generator; add a dedicated `/api/workers/[id]/finiquitos/[finiquitoId]/download` route mirroring `/vacations/[vacationId]/download`. Rejected alternative: a fully dedicated generator route — duplicates auth/upload/persist plumbing for no benefit.

### DB-drift implication
Option 1 requires new tables (`Finiquito`, `FiniquitoItem`) and therefore a **new manual SQL migration** in `prisma/migrations/*.sql`, applied in the Supabase SQL Editor **before** the deploy that references them (the repo does not use `prisma migrate`). If the code ships first, the app throws `P2021` (table does not exist) on the first finiquito — same failure class as the past `Contract`/`ContractType` drift. Option 2 (JSON) would avoid new tables entirely; the recommendation trades that safety for a queryable relational model.

## Affected Areas

| Area | Impact | Description |
|------|--------|-------------|
| prisma/schema.prisma | Modified | New `Finiquito` + `FiniquitoItem` models and finiquito enums (causal, tributación); `TipoDoc.FINIQUITO` already exists (line 203) |
| prisma/migrations/*.sql | New | Manual SQL for Supabase (repo does not use prisma migrate) |
| lib/finiquito/ | New | Causales catalog (art. 159/160/161/161 bis/171), zod schemas, `$ Total Finiquito` sum, date/length validation |
| lib/pdf/finiquito-template.tsx | New | Legal finiquito PDF (`@react-pdf/renderer`) |
| app/api/workers/[id]/documents/generate/route.tsx | Modified | New `type: "FINIQUITO"` branch (upload + `DocumentoTrabajador` + `Finiquito`/items) |
| app/api/workers/[id]/finiquitos/[finiquitoId]/download/route.ts | New | Signed-URL download with `userCompany` access check |
| app/dashboard/trabajadores/[id]/_components/Finiquito.tsx | New | Capture form (header, Detalle a Pagar grid, causal, footer) with live total |
| app/dashboard/trabajadores/[id]/_components/DocumentosExtras.tsx | Modified | Wire the existing placeholder button (lines 44-46) to open the capture form |
| app/dashboard/trabajadores/[id]/page.tsx | Modified | Include `finiquitos` in the worker query; pass to the tab |
| lib/storage.ts | None | Reused as-is (`worker-documents` bucket) |
| docs/ROADMAP.md | Modified | Record completion + note the new manual SQL |

## Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| DB drift (P2021/P2022) on deploy | Med | Apply SQL manually in Supabase before deploy; verify `information_schema.tables` first; reference SQL in `prisma/migrations/` |
| Accountant assumes the system computes topes/legal amounts | Med | Explicit in-form disclaimer + out-of-scope statement; all amounts are manual and editable |
| PDF layout does not match the legal finiquito format | Med | Template reviewed against an official sample before archive; content-driven layout from `lib/finiquito/` data |
| Itemized payload validation gaps (negatives, empty rows, total mismatch) | Low | zod schema in `lib/finiquito/`; server recomputes total, never trusts the client |
| IDOR on the download route (generate route today checks session only) | Med | Enforce `userCompany.findFirst` in the new download route; align with the 2026-08-10 IDOR fix |
| Causal list transcription errors | Low | Sub-causales carried verbatim from the user-provided official list; enumerated in the spec and reviewed |

## Rollback Plan
Additive-only DB change: new `Finiquito`/`FiniquitoItem` tables and finiquito enums; no existing column or table is altered, and no data migration is required. Rollback steps:
1. `git revert` the deploy commit(s) to remove the code, route, and UI wiring.
2. Leave the new tables in place (harmless if unused) OR drop them explicitly (`DROP TABLE "FiniquitoItem"; DROP TABLE "Finiquito";`) if a clean schema is required. Run this manually in the Supabase SQL Editor.
3. Remove the new enum types only if no other object references them.
No `prisma migrate` is involved at any point. Because the change is additive and the feature is gated behind an explicit user action (button + form), a revert has no impact on existing workers, documents, or liquidaciones.

## Dependencies
- `@react-pdf/renderer` (^4.3.1) — already in use by `lib/pdf/`.
- Supabase Storage bucket `worker-documents` + `lib/storage.ts` (reused).
- Existing helpers `lib/numero-en-palabras.ts` and `lib/utils/rut.ts` (already present).
- The user-provided official causal list (art. 159/160/161/161 bis/171) for the spec.

## Success Criteria
- [ ] Accountant can open the finiquito form from the worker file, add editable item rows (incl. negatives), pick a causal, and see a live `$ Total Finiquito`.
- [ ] Generated finiquito is stored (domain row + items + `DocumentoTrabajador`), rendered as a legal PDF, uploaded, and listed with a working signed-URL download.
- [ ] Download route enforces `userCompany` access (no IDOR); generate route validates input with zod.
- [ ] Manual SQL applied to Supabase before deploy; no `P2021`/`P2022` on the first finiquito in production.
- [ ] `npm run build` and `npm run lint` pass.
