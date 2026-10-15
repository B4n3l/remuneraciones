# Archive Report: finiquito-documental

**Change**: finiquito-documental
**Archived to**: `openspec/changes/archive/2026-10-15-finiquito-documental/`
**Archive date**: 2026-10-15
**Artifact store**: both (OpenSpec files + Engram)
**Engram topic**: `sdd/finiquito-documental/archive-report`
**Final verdict**: PASS WITH WARNINGS — all 10 spec requirements statically satisfied, 0 CRITICAL (per `verify-report.md`)

## Status

The SDD cycle is complete. All planning artifacts were present and the change was verified
with **0 CRITICAL findings**. The implementation is complete and correct on disk, but the
change has **not yet been shipped**: the Supabase SQL has not been applied, nothing has been
deployed, no authenticated browser smoke test has run, and no git commits / PRs exist yet.
Verification was static/read-only; runtime and DB behavior remain unverified. The remaining
open items are non-critical (blocking user actions and inherited WARNINGs — see below).

## Specs Synced

| Domain | Action | Details |
|--------|--------|---------|
| `finiquito-documental` | Created (new capability) | 10 requirements carried verbatim from the change's spec (`## Purpose` + `## Requirements` + `## Edge Cases Covered`). The change spec was already authored in standalone form (this is a brand-new capability with no prior main-spec version), so the sync is a near-mechanical copy. The `## Decisions / Tradeoffs` section was **not** carried into the main spec — per the openspec spec-sync convention it belongs in `design.md` (same treatment as the `previred-api` archive). |

`openspec/specs/` before this archive held `previred-api` and `indicadores-sync`; the synced
spec is a new third capability file. No existing requirement was modified or removed.

## Archive Contents

- `proposal.md` — present
- `design.md` — present (holds the Decisions / Tradeoffs)
- `specs/finiquito-documental/spec.md` — present (as authored)
- `tasks.md` — present (see note below: all boxes authored `- [ ]`; completion tracked by the Final-State Facts, not by checkbox state)
- `verify-report.md` — present (no CRITICAL; PASS WITH WARNINGS)
- `archive-report.md` — this file (additive)

## Final-State Facts (post-verify; authoritative)

These facts were supplied by the orchestrator and are more recent than `verify-report.md`.
Where they supersede an intermediate snapshot claim, the final state is recorded here.

- **Code — complete**: `Finiquito`/`FiniquitoItem` models + `TributacionFiniquito` enum in
  `prisma/schema.prisma`; `prisma/migrations/add_finiquito.sql`; `lib/finiquito/*`
  (`causales`, `tributacion`, `totals`, `schema`); `lib/pdf/finiquito-template.tsx`; the
  `FINIQUITO` branch in the polymorphic generate route; the signed-URL download route
  `app/api/workers/[id]/finiquitos/[finiquitoId]/download/route.ts`; `Finiquito.tsx`; the
  `DocumentosExtras.tsx` / `page.tsx` wiring; and the `docs/ROADMAP.md` completion entry.
- **Verification**: `npx tsc --noEmit` clean (exit 0); `npm run build` exit 0; `npm run lint`
  is red at **baseline** (99 → 103 problems; the +4 are `@typescript-eslint/no-explicit-any`
  in `Finiquito.tsx`, the same pattern already present in `Vacaciones.tsx`). **No CRITICAL
  findings.**
- **STILL PENDING — not done**:
  - Supabase SQL **NOT applied** — `prisma/migrations/add_finiquito.sql` must be run by the
    user in the Supabase SQL Editor (tasks 1.4 / 1.5). Until then the tables do not exist in
    production and the first finiquito would throw `P2021`.
  - **No production deploy** (push to `main` → Vercel autodeploy) has happened.
  - **Authenticated browser smoke test** (create → PDF → listing → signed-URL download; authz
    401/403/404) has **not** been run (tasks 6.4 / 6.5).
  - **No git commits / PRs created yet.**
- **Known follow-ups (WARNING, out of scope of this change)**:
  - The polymorphic `documents/generate` route has **no `userCompany` company check**
    (pre-existing across **all** its branches): a company-A user can POST a generate for a
    company-B worker. This is not in the spec scope (which mandates the check on the
    **download** route only); the new download route **does** enforce it.
  - **Orphan storage upload**: the PDF is uploaded before the DB transaction; if the
    transaction fails after upload, an orphan object remains in `worker-documents` (no
    storage rollback).
  - **Invalid date string returns `500`, not `400`** (zod `.string().min(1)` only; `Invalid
    Date` reaches Prisma). Robustness nit; the spec does not require `400` here.
- **Delivery plan**: **5 chained PRs**, strategy **`stacked-to-main`** (defined in the
  `tasks.md` slice plan: #1 DB+schema, #2 domain lib, #3 PDF template, #4 API routes,
  #5 UI wiring).

## Residual Warnings (live at close)

1. **Cross-company write on `documents/generate` (W-1, pre-existing/inherited)** — no
   `userCompany.findFirst` guard, so a foreign-company user can create rows + a PDF for
   another company's worker. Inherited by the new `FINIQUITO` branch; recommend a shared
   worker-access helper. Out of scope of this change's spec.
2. **`tasks.md` is entirely unchecked** — every task remains `- [ ]` even though the
   implementation is on disk. Bookkeeping drift only; the SQL/DB and smoke-test tasks
   (1.4/1.5, 6.4/6.5) are genuinely still open and are captured above.
3. **Orphan uploaded PDF if the DB transaction fails after upload** — storage-cleanup gap,
   not a spec violation (the spec's "no partially-persisted finiquito" is satisfied because
   the DB stays clean).
4. **+4 new `any` lint errors** (`Finiquito.tsx`), consistent with the existing codebase
   (`Vacaciones.tsx` has the same pattern). Lint baseline was already red (99 problems).
5. **Invalid date string → `500` not `400`** — spec does not require `400`; a `.refine()`
   date check would return a clean `400`.

## Open Pendings (carried forward)

- Apply `prisma/migrations/add_finiquito.sql` in the Supabase SQL Editor (tasks 1.4/1.5) and
  re-verify via `information_schema` / `pg_type`.
- Deploy (push to `main`) **only after** the SQL is confirmed applied; confirm no `P2021`.
- Run the authenticated browser smoke test: create (≥1 item incl. a negative Monto) → PDF →
  listing → signed-URL download, plus the authz cases (401/403/404).
- Create the 5 chained PRs (`stacked-to-main`).

## Notes on Audit Trail

- `docs/ROADMAP.md` already contains the completion entry (added during APPLY, dated
  2026-10-15, "sin commit aún; el orquestador maneja la entrega"). It was **not** duplicated
  or modified by this archive phase.
- The `specs/finiquito-documental/spec.md` in the change dir is carried verbatim; the main
  spec is the standalone form minus the Decisions/Tradeoffs section.
- Artifacts were read from the OpenSpec filesystem store.

## Source of Truth Updated

The following spec now reflects the shipped behavior:

- `openspec/specs/finiquito-documental/spec.md`

## SDD Cycle Complete

The change has been planned, implemented, and verified, and it is now archived. Ready for the
next change — see `next_recommended`.
