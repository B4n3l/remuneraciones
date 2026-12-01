# Tasks: Finiquito Documental (v1)

## Review Workload Forecast

```text
Estimated changed lines: 1100
400-line budget risk: High
Chained PRs recommended: Yes
Decision needed before apply: Yes
```

`delivery_strategy=auto-chain`, `review_budget_lines=400`. `chain_strategy` is **NOT
yet chosen** — this must be decided before APPLY (stacked-to-main vs. feature-branch
chain). The forecast is High: two new tables + a manual SQL script, four `lib/finiquito/`
modules, a large PDF template, a generate-route branch, a new download route, and a large
capture-form component. No cohesive slice exceeds the budget, so no `size:exception` is
needed once split as below.

### Slice plan (chained PRs)

| PR | Slice | Contents | Depends on |
|----|-------|----------|------------|
| #1 | DB + schema | `prisma/schema.prisma` + `prisma/migrations/add_finiquito.sql` | — |
| #2 | Domain lib | `lib/finiquito/{causales,tributacion,totals,schema}.ts` | — |
| #3 | PDF template | `lib/pdf/finiquito-template.tsx` | #2 (label helper) |
| #4 | API routes | generate-route `FINIQUITO` branch + `finiquitos/[finiquitoId]/download/route.ts` | #1, #2, #3 |
| #5 | UI wiring | `Finiquito.tsx` + `DocumentosExtras.tsx` + `page.tsx` | #2, #4 |

Each PR lands independently (nothing references the tables until PR #4). PR #1 and PR #2
can land in either order; PR #4 requires the SQL to be applied to Supabase (Phase 1) before
its deploy reaches production.

### Suggested Work Units

| Unit | Goal | PR | Test cmd | Runtime | Rollback |
|------|------|----|----------|---------|----------|
| A | Finiquito/FiniquitoItem schema + idempotent Supabase SQL | PR #1 | `npx tsc --noEmit` | Apply SQL in Supabase; re-query `information_schema` | Drop tables/enum or `git revert`; additive-only |
| B | Causal catalog + zod schemas + total sum + tributación map | PR #2 | `npx tsc --noEmit` | Zod parse of a sample payload (negatives, min 1 item) | Revert `lib/finiquito/*` |
| C | Legal finiquito PDF template | PR #3 | `npx tsc --noEmit` | Render `<FiniquitoTemplate/>` → `.toBlob()` locally | Revert `lib/pdf/finiquito-template.tsx` |
| D | Generate branch + signed-URL download route w/ company check | PR #4 | `npm run lint && npx tsc --noEmit` | POST generate → 200; foreign-company GET → 403 | Revert route diffs |
| E | Capture form + placeholder wiring + worker query include | PR #5 | `npm run build` | Create → list → download end-to-end | Revert UI/page diffs |

> Threat matrix: N/A (no shell/subprocess/VCS boundary). The download route's auth +
> company-access boundary is specified by the spec's download scenarios.

## Phase 1: Migration / DB — BLOCKING PREREQUISITE (before any deploy)

> This phase MUST complete before the code deploy in Phase 7. The agent CANNOT run the
> SQL: **the user runs it in the Supabase SQL Editor**. The repo does not use
> `prisma migrate`.

- [ ] 1.1 `prisma/schema.prisma`: add `finiquitos Finiquito[]` back-relation to `Worker` (after `documentos DocumentoTrabajador[]`)
- [ ] 1.2 `prisma/schema.prisma`: add `Finiquito` model, `FiniquitoItem` model, and `enum TributacionFiniquito` (append after the `TipoDoc`/`DocumentoTrabajador` block; `TipoDoc.FINIQUITO` already exists)
- [ ] 1.3 Create `prisma/migrations/add_finiquito.sql`: idempotent enum + both tables + indexes + FKs (reference script; mirrors the models)
- [ ] 1.4 **BLOCKING (user)** — run the read-only drift check in the Supabase SQL Editor: `information_schema.columns` for `Finiquito`/`FiniquitoItem` and `pg_type` for `TributacionFiniquito`; confirm all are absent
- [ ] 1.5 **BLOCKING (user)** — apply `add_finiquito.sql` in the Supabase SQL Editor, then re-run the drift check and confirm the tables/indexes/FKs/enum now exist with the expected columns
- [ ] 1.6 Regenerate the Prisma client (`npx prisma generate`; also runs on `npm run build`) and confirm no `P2021`

## Phase 2: Domain library `lib/finiquito/` (PR #2)

- [ ] 2.1 `lib/finiquito/causales.ts`: `CAUSALES_FINIQUITO` (23 official strings, verbatim), `CAUSALES_FRECUENTES`, `causalOptionsOrdenadas()`
- [ ] 2.2 `lib/finiquito/tributacion.ts`: `TributacionValor`, `TRIBUTACION_OPCIONES`, `tributacionLabel()`
- [ ] 2.3 `lib/finiquito/totals.ts`: `calcularTotalFiniquito(items)` server-side sum
- [ ] 2.4 `lib/finiquito/schema.ts`: `finiquitoItemSchema`, `finiquitoHeaderSchema`, `finiquitoFooterSchema`, `finiquitoGenerateSchema` (length limits, `min(1)` item, negative `monto` allowed, unknown keys stripped)
- [ ] 2.5 Verify: `npx tsc --noEmit` clean on the new modules

## Phase 3: PDF template (PR #3)

- [ ] 3.1 `lib/pdf/finiquito-template.tsx`: `FiniquitoPdfItem`/`FiniquitoPdfData` interfaces + `FiniquitoTemplate` component (header, worker/company data, causal, Detalle a Pagar table, `$ Total Finiquito` + total-in-words, footer, signatures), mirroring `lib/pdf/vacation-templates.tsx`
- [ ] 3.2 Verify: render `<FiniquitoTemplate data={...}/>` → `pdf(...).toBlob()` locally; confirm header, causal verbatim, every item Monto, total, and footer render

## Phase 4: API routes (PR #4)

- [ ] 4.1 `app/api/workers/[id]/documents/generate/route.tsx`: add imports (`FiniquitoTemplate`, `finiquitoGenerateSchema`, `calcularTotalFiniquito`, `tributacionLabel`)
- [ ] 4.2 same file: insert the `FINIQUITO` branch (validate via zod → 400 on failure; reject `finContrato < inicioContrato`; server-side total; render PDF; `uploadWorkerDocument`; single `prisma.$transaction` writing `DocumentoTrabajador(tipo=FINIQUITO)` + `Finiquito` + nested `FiniquitoItem` creates)
- [ ] 4.3 Create `app/api/workers/[id]/finiquitos/[finiquitoId]/download/route.ts`: `auth()` → 401; `finiquito.findUnique` + `workerId` match + `comprobantePath` → 404; `userCompany.findFirst` (SUPER_ADMIN bypass) → 403; `getWorkerDocumentSignedUrl` → 200
- [ ] 4.4 Verify: `npm run lint && npx tsc --noEmit`; POST generate returns 200; foreign-company GET returns 403; unauthenticated returns 401; unknown id returns 404

## Phase 5: UI wiring (PR #5)

- [ ] 5.1 `app/dashboard/trabajadores/[id]/_components/Finiquito.tsx` (new, `"use client"`): header grid (defaults `fuente=20`, `fecha=today`), causal select (`causalOptionsOrdenadas`), Detalle a Pagar dynamic rows (`dj1887`, `tributacion`, `descripcion`, `monto`, remove/add), live `$ Total Finiquito`, footer fields, required manual-amounts disclaimer, submit to `documents/generate`, generated `worker.finiquitos` list with download buttons (`Number(...)` the Decimals)
- [ ] 5.2 `app/dashboard/trabajadores/[id]/_components/DocumentosExtras.tsx`: add `showFiniquito` state, wire the placeholder button (lines 44-46) to toggle it, render `<Finiquito .../>` after the header
- [ ] 5.3 `app/dashboard/trabajadores/[id]/page.tsx`: add `finiquitos: { orderBy: { createdAt: 'desc' } }` to the worker `include` (after `documentos`)
- [ ] 5.4 Verify: `npx tsc --noEmit`; open the worker Documentos tab and confirm the form opens, live total updates, and the generated list renders (incl. empty state)

## Phase 6: Verification

- [ ] 6.1 `npx tsc --noEmit` — strict TS clean
- [ ] 6.2 `npm run lint` — ESLint clean
- [ ] 6.3 `npm run build` — Prisma client + routes/components compile
- [ ] 6.4 Manual smoke test (authenticated): create a finiquito with ≥1 item incl. a negative Monto → confirm PDF, listing, and signed-URL download; confirm the stored total equals the server sum and the client total is ignored
- [ ] 6.5 Manual smoke test (authz): a foreign-company user hits the download route → 403; unauthenticated → 401; unknown/foreign finiquito id → 404

## Phase 7: Rollout & docs (after Phase 1 SQL is confirmed applied)

- [ ] 7.1 `docs/ROADMAP.md`: record the feature completion, the commit hash, and the new manual SQL requirement (`prisma/migrations/add_finiquito.sql`)
- [ ] 7.2 Deploy: push to `main` (Vercel autodeploy) **only after** Phase 1.5 is confirmed; confirm no `P2021`/`P2022` on the first production finiquito
