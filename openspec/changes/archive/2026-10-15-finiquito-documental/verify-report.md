# Verify Report — `finiquito-documental`

- **Change**: `finiquito-documental`
- **Spec**: `openspec/changes/finiquito-documental/specs/finiquito-documental/spec.md`
- **Mode**: SDD VERIFY, fresh independent context (fallback; `sdd-verify-hybrid-duo` unavailable)
- **Date**: 2026-10-15
- **Verified revision**: working tree (uncommitted). `git status`: modified `generate/route.tsx`, `DocumentosExtras.tsx`, `page.tsx`, `docs/ROADMAP.md`, `schema.prisma`; new `lib/finiquito/`, `lib/pdf/finiquito-template.tsx`, `finiquitos/[finiquitoId]/download/`, `Finiquito.tsx`, `prisma/migrations/add_finiquito.sql`, `openspec/changes/finiquito-documental/`.
- **Verdict**: No CRITICAL findings. Implementation satisfies every spec requirement that is statically verifiable. Runtime/DB and browser behavior remain **not verifiable in this environment**.

---

## Method

Read the actual on-disk implementation (schema, SQL, lib modules, both routes, PDF template, UI components, page query) and compared it line-by-line against the spec. Ran `npx tsc --noEmit`, `npm run lint` (with a `git stash -u` baseline diff), and `npm run build`. Static/read-only verification only — no product code was modified.

---

## 1. Requirement-by-requirement verification

| # | Requirement | Verdict | Evidence |
|---|-------------|---------|----------|
| 1 | **Header field capture** — all fields present, `Fuente` default 20, `Fecha` default today | PASS | `Finiquito.tsx:51-66` (state defaults `fuente: 20`, `fecha: todayIso()`); `Finiquito.tsx:30-32` `todayIso()`. Every header field rendered: `Finiquito.tsx:163-306`. |
| 1a | **Length limits enforced server-side → 400, no persist** | PASS | `schema.ts:18-25` (`lugarPrestacion`/`informacionPagos` `.max(200)`, `justificacionCausal` `.max(500)`, `informacionAdicional` `.max(2500)`); `route.tsx:259-265` `safeParse` → `400` **before** any write. |
| 2 | **Causal enumerated catalog (23 verbatim)** | PASS | `causales.ts:1-25` — programmatic diff against the spec list: **23/23 identical**, including trailing punctuation (`Art. 161 Num. 2 - Desahucio escrito del empleador` has no period in both). |
| 2a | **Unselected / out-of-catalog rejected → 400** | PASS | `schema.ts:4,38` `z.enum(causalValues)`; missing/empty/foreign value fails `safeParse` → `route.tsx:259-265` `400`. |
| 2b | **Most-frequent causales surfaced first** | PASS | `causales.ts:28-43` `CAUSALES_FRECUENTES` first, then remaining catalog order; selects from `causalOptionsOrdenadas()` at `Finiquito.tsx:67,316`. |
| 3 | **Detalle a Pagar itemized capture** — DJ 1887, Tributación, Descripción, Monto, editable; **min 1** | PASS | `schema.ts:6-11,39` (`dj1887: z.boolean()`, `tributacion: z.enum([...])`, `descripcion.trim().min(1)`, `monto: z.number()`, `items … .min(1)`). UI rows: `Finiquito.tsx:338-398`. |
| 3a | **Negative Monto accepted and preserved (not coerced to abs)** | PASS | `schema.ts:10` comment + no `.abs()`/`.nonnegative()`; `totals.ts:1-3` sums signed values; `Finiquito.tsx:383` `parseFloat` keeps sign. |
| 3b | **Zero items / empty Descripción / invalid Tributación → 400** | PASS | `schema.ts:9,39` + enum; `route.tsx:259-265`. |
| 4 | **Server-side total; client total ignored** | PASS | `route.tsx:277` `calcularTotalFiniquito(d.items)` then stored at `route.tsx:352`. The schema (`schema.ts:35-42`) has **no `total` key** and is a default (strip) `z.object`, so any client-supplied total is stripped and never read. Client sends no total (`Finiquito.tsx:104-111`). |
| 4a | **Live total updates in form** | PASS | `Finiquito.tsx:76` `calcularTotalFiniquito(items)` recomputed on every render; rendered at `Finiquito.tsx:400-403`. |
| 5 | **Footer field capture** (`Forma de Pago`, `N° Cheque o Cuotas`, `Cantidad liquidaciones adjuntas`) | PASS | `schema.ts:30-33`; persisted `route.tsx:341,350-351`; UI `Finiquito.tsx:407-431`. |
| 6 | **Persistence** — 1 `Finiquito` + N `FiniquitoItem` + 1 `DocumentoTrabajador(tipo=FINIQUITO)`, worker-associated | PASS | `route.tsx:320-367` single `$transaction`: `documentoTrabajador.create({ tipo: "FINIQUITO" })` (321-330), `finiquito.create({ workerId: id, items: { create: [...] } })` (332-364). |
| 6a | **Failure → no partial finiquito** | PASS (logic) | Upload (`route.tsx:317`) precedes the transaction and throws before any write; the DB transaction is atomic so `DocumentoTrabajador`/`Finiquito`/items cannot partially persist. See SUGGESTION-1 for the upload-then-rollback orphan-file nuance. |
| 7 | **PDF rendering** — header, causal verbatim, items+montos, total, footer, uploaded to `worker-documents` | PASS | `lib/pdf/finiquito-template.tsx:184-339`; upload via `uploadWorkerDocument` (`route.tsx:317`) → bucket `worker-documents` (`lib/storage.ts:9`); path referenced by both the `Finiquito` and `DocumentoTrabajador` rows (`route.tsx:326,353`). Total in words via `numeroEnPalabras` (`route.tsx:307`). |
| 8 | **Listing** in worker file + empty state | PASS | `Finiquito.tsx:463-517` list (date/causal/total) and empty state `510-516`; reached via `DocumentosExtras.tsx:55`; query include at `page.tsx:36-38`. |
| 9 | **Download via signed URL** 401/403/404/200 + `userCompany.findFirst` (no IDOR) | PASS | `download/route.ts:13-48`. 401 (`14-16`), 404 for missing/foreign/no-path (`25-27`), 403 non-SUPER_ADMIN without `userCompany.findFirst` match (`30-40`), 200 + `getWorkerDocumentSignedUrl` (`42-48`). Mirrors `vacations/[vacationId]/download/route.ts` exactly. |
| 10 | **Explicit non-goals** — no legal/tax computation in v1 | PASS | Only arithmetic present is the item sum (`totals.ts`) and a number→words formatter (`numeroEnPalabras`). No UF/tope/11-year/mes-de-aviso/recargo/Impuesto Único/AFC logic anywhere in `lib/finiquito/*`, the routes, or the template. Disclaimer rendered: `Finiquito.tsx:433-436`. |

**Catalog verbatim check** (script): spec-extracted causal list vs `causales.ts` — first 23 entries `IDENTICAL`; the 5 extra file entries are the `CAUSALES_FRECUENTES` reorder array (duplicates, not new catalog values).

---

## 2. Deliberate deviation — `<Finiquito/>` mounted unconditionally

**Assessment: correct, NOT a defect.**

`DocumentosExtras.tsx:55` always renders `<Finiquito worker={worker} open={showFiniquito} …/>`; inside, `open` gates **only** the capture form (`Finiquito.tsx:152`), while the "Finiquitos generados" list (`Finiquito.tsx:463-517`) is always rendered.

The spec requirement *Finiquito listing* is: "WHEN the accountant opens the worker file **finiquito/document section** → THEN each generated finiquito is listed". `DocumentosExtras` **is** the Documentos tab (`page.tsx:59`), so opening that section immediately lists the finiquitos — exactly what the scenario asks. Gating the list behind the "Generar Finiquito" button would actually be worse (you'd have to open a form to see history). No spec sentence requires the list to be collapsed. Keep as-is.

---

## 3. Decimal serialization check (the `Number(...)` pattern)

**PASS.** `page.tsx:48` serializes the worker via `JSON.parse(JSON.stringify(worker))` before passing to client components, so `totalFiniquito` (a Prisma `Decimal`) arrives as a **string**. `Finiquito.tsx:488` formats the list total as `formatCurrency(Number(f.totalFiniquito))` — converted before formatting. The live total is summed from in-form `number`s (`totals.ts` consumed at `Finiquito.tsx:76`), and the server sums `z.number()` values. No Decimal is used in arithmetic or passed to `Intl.NumberFormat` unchecked.

---

## 4. Build tooling — exact outcomes

| Command | Result |
|---------|--------|
| `npx tsc --noEmit` | **exit 0** — clean, strict TS. |
| `npm run lint` (current tree) | **exit 1** — `103 problems (61 errors, 42 warnings)`. |
| `npm run lint` (baseline, `git stash -u`) | **exit 1** — `99 problems (57 errors, 42 warnings)`. |
| **Lint delta** | **+4 problems, +4 errors, +0 warnings** — all four new errors are `@typescript-eslint/no-explicit-any` in the new `Finiquito.tsx` (`:39`, `:122`, `:141`, `:479`). `DocumentosExtras.tsx` and the rest are unchanged (its 3 `any` + 1 unused-`es` warning pre-exist). |
| `npm run build` | **exit 0** — Prisma client + all routes compile; `/api/workers/[id]/finiquitos/[finiquitoId]/download` is listed as a dynamic route. |

Lint is red at baseline (whole codebase uses `any`); the change adds 4 `any` errors consistent with the existing style. See SUGGESTION-2.

---

## 5. `prisma migrate` / production credentials

**PASS.** No `prisma migrate`, `$executeRaw`, or `DATABASE_URL`/`SUPABASE_SERVICE_ROLE` usage in any finiquito artifact (`grep` returned nothing). `docs/MIGRACION-VPS.md:11` confirms the repo convention is `prisma db push` + versioned raw SQL, no `prisma migrate`. Migration is the manual idempotent script.

---

## 6. SQL ↔ Prisma model parity (`add_finiquito.sql`)

**PASS — column names, types, nullability, defaults, indexes, FKs all match.**

- `Finiquito` (SQL `31-57`) ↔ `model Finiquito` (`schema.prisma:208-248`): `id` PK, `workerId` NN, `fuente` `INTEGER NOT NULL DEFAULT 20`, four `TIMESTAMP(3) NOT NULL` dates, `lugarPrestacion`/`informacionPagos`/`formaPago`/`justificacionCausal`/`informacionAdicional`/`representanteLegal`/`causal` `TEXT NOT NULL`, nullable `tipoCuenta`/`numeroCuenta`/`banco`/`retencionJudicial`/`numeroChequeCuotas`/`cantidadLiquidaciones`/`comprobantePath`, `totalFiniquito DECIMAL(12,2) NOT NULL`, `createdAt … DEFAULT CURRENT_TIMESTAMP`, `updatedAt TIMESTAMP(3) NOT NULL`. ✔
- `FiniquitoItem` (SQL `62-73`) ↔ `schema.prisma:250-263`: `dj1887 BOOLEAN NOT NULL DEFAULT false`, `tributacion "TributacionFiniquito"`, `descripcion TEXT NOT NULL`, `monto DECIMAL(12,2) NOT NULL`, `orden INTEGER NOT NULL DEFAULT 0`, `createdAt DEFAULT CURRENT_TIMESTAMP`. ✔
- Enum (SQL `23-28`) ↔ `schema.prisma:265-268`: `('TRIBUTABLE','NO_TRIBUTABLE')`. ✔
- Indexes: `Finiquito_workerId_idx` (SQL `59`) ↔ `@@index([workerId])` (`247`); `FiniquitoItem_finiquitoId_idx` (SQL `75`) ↔ `@@index([finiquitoId])` (`262`). ✔
- FKs: `Finiquito_workerId_fkey` → `Worker(id) ON DELETE CASCADE ON UPDATE CASCADE` (SQL `80-83`) ↔ `onDelete: Cascade` (`244`); `FiniquitoItem_finiquitoId_fkey` → `Finiquito(id)` cascade (SQL `85-88`) ↔ `260`. ✔
- Script is idempotent (`DO $$ … IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`). ✔

---

## Findings

### CRITICAL
None.

### WARNING

- **W-1 — Cross-company write on the generate route (pre-existing, inherited).** `app/api/workers/[id]/documents/generate/route.tsx:32-52` checks only `auth()` and worker existence — there is **no `userCompany.findFirst` guard**. A user authenticated to company A can POST a `FINIQUITO` (or CONTRATO/VACACIONES/ANEXO) against a worker of company B, creating rows and a PDF for a foreign worker. The spec scopes the mandatory company check to the **download** route only, so this does not break a stated requirement of this change, but it is a real write-side authz gap that the new `FINIQUITO` branch inherits. Recommend adding the same company guard to `documents/generate` (or a shared worker-access helper).
- **W-2 — `tasks.md` is entirely unchecked.** Every task in `openspec/changes/finiquito-documental/tasks.md` remains `- [ ]` despite the implementation being present on disk. Process/bookkeeping drift; it obscures which tasks (notably 1.4/1.5 SQL, 6.4/6.5 smoke tests) are actually still open.

### SUGGESTION

- **S-1 — Upload is not rolled back if the DB transaction fails.** `route.tsx:317` uploads the PDF before the transaction (`320-367`); if the transaction throws, an orphan object remains in `worker-documents`. Not a spec violation ("no partially-persisted finiquito" is satisfied — the DB stays clean), but a storage-cleanup gap. Consider `try/catch` with a best-effort delete, or a compensating cleanup.
- **S-2 — 4 new `any` lint errors.** `Finiquito.tsx:39,122,141,479` introduce `@typescript-eslint/no-explicit-any` (delta vs. baseline: 57→61 errors). Consistent with the existing codebase, but typing `worker` (`FiniquitoProps`) and the `catch (error: any)` sites would keep the delta at zero.
- **S-3 — Invalid date strings yield `500`, not `400`.** `schema.ts:15-17` validates `fecha`/`inicioContrato`/`finContrato` as `.string().min(1)` only; a non-date string passes zod and `new Date(...)` becomes `Invalid Date`, which Prisma rejects → caught at `route.tsx:374-377` as `500`. The UI sends valid dates, and the spec does not require `400` here, so this is a robustness nit; a `.refine()` date check would return a clean `400`.
- **S-4 — `fuente` can be sent as `NaN`.** Clearing the numeric `Fuente` input makes `parseInt("") → NaN → JSON null` (`Finiquito.tsx:169`), which `z.number()` rejects as `400`. Minor UX; a fallback to `20` on empty input avoids a confusing server error.

---

## Not verifiable in this environment (do NOT read as PASS)

- **Database runtime** — `prisma/migrations/add_finiquito.sql` has not been confirmed applied in the Supabase SQL Editor. Blocking user tasks **1.4 / 1.5** are still open. Until applied, the first production finiquito will throw `P2021` (table does not exist). Static SQL↔model parity is verified (§6), but live schema/existence is **not**.
- **Authenticated browser smoke test** — end-to-end create → PDF → listing → signed-URL download with a real `≥1` item incl. a negative Monto, plus the authz cases (401/403/404). Tasks **6.4 / 6.5** remain open. Route logic is verified statically (§1 #9); runtime behavior is **not**.

---

## SDD Result Contract

```yaml
status: verified
executive_summary: >
  Fresh-context verification of finiquito-documental against the spec found NO CRITICAL
  findings. Every spec requirement that is statically checkable is satisfied: header
  length limits enforced server-side (400 before any write), the 23-value causal catalog
  is byte-for-byte verbatim and server-validated, items require ≥1 with negatives
  preserved, the total is recomputed server-side with the client value stripped by zod,
  the three writes are atomic in one prisma.$transaction, the download route mirrors the
  vacations route with 401/403/404/200 + userCompany.findFirst, no legal/tax computation
  exists, and the migration SQL matches the Prisma models. tsc is clean (exit 0), build
  passes (exit 0), and lint regresses only +4 baseline-consistent `any` errors. The
  unconditional <Finiquito/> mount is CORRECT per the "listing" requirement (the list
  belongs to the Documentos tab, which is the document section). Runtime/DB behavior is
  NOT verifiable here because the Supabase SQL (tasks 1.4/1.5) and the authenticated smoke
  test (6.4/6.5) are still open.
artifacts:
  - openspec/changes/finiquito-documental/verify-report.md
  - engrarm:remuneraciones:sdd/finiquito-documental/verify-report
next_recommended: archive
risks:
  - "WARNING W-1: documents/generate route has no userCompany check (pre-existing, inherited) → cross-company write possible; spec only mandates the check on download."
  - "WARNING W-2: tasks.md fully unchecked; 1.4/1.5 (apply SQL) and 6.4/6.5 (smoke) genuinely remain open."
  - "Not verifiable here: DB schema existence in production and end-to-end browser behavior."
  - "SUGGESTION S-1: orphan uploaded PDF if the DB transaction fails after upload (no storage rollback)."
  - "SUGGESTION S-2/S-3/S-4: +4 new any lint errors; invalid date → 500 not 400; fuente NaN → 400."
skill_resolution:
  - "No skill matched the verification task (read-only spec-vs-code audit); none loaded."
```

---

*Read-only verification. No product code was modified. The only file written is this report.*
