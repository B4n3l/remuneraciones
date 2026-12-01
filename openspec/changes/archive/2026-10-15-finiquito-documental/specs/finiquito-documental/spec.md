# finiquito-documental Specification

## Purpose

`finiquito-documental` is the **pure documental** finiquito capability: an accountant opens the worker file, types every value (header, causal, itemized "Detalle a Pagar", footer), the system stores the finiquito, renders a legally-shaped PDF, uploads it, and lists it for download. The system does **not** compute legal severance amounts in v1 — every monto is manual and editable.

This is a new capability; `openspec/specs/` previously held only `previred-api` and `indicadores-sync`. The capture/persist/PDF/list flow reuses the established document pipeline recorded in `docs/ROADMAP.md` (Vacaciones precedent, 2026-07-15) and the download routes MUST carry the company-access check added by the IDOR fix of 2026-08-10.

## Requirements

### Requirement: Header field capture

The capture form MUST collect the finiquito header fields with the stated validation constraints, and the server MUST reject payloads that violate them.

| Field (UI label, Spanish) | Constraint |
|---|---|
| Fuente | Numeric, default `20` |
| Fecha | Date, default today |
| Inicio Contrato | Date |
| Fin Contrato | Date |
| Lugar Prestación Servicios | String, MUST be ≤ 200 chars |
| Información de Pagos | String, MUST be ≤ 200 chars |
| Forma Pago | Enumerated selection |
| Tipo Cuenta | Enumerated selection |
| N° Cuenta | String |
| Banco | String / enumerated selection |
| Justificación Causal | String, MUST be ≤ 500 chars |
| Información Adicional | String, MUST be ≤ 2500 chars |
| Retención Judicial | Optional value |
| Representante legal | String |

- GIVEN the accountant opens the finiquito form
- WHEN the form renders with no prior input
- THEN `Fuente` defaults to `20` and `Fecha` defaults to the current date
- AND every field above is present and editable

- GIVEN a header field exceeds its maximum length (`Lugar Prestación Servicios` > 200, `Información de Pagos` > 200, `Justificación Causal` > 500, or `Información Adicional` > 2500)
- WHEN the payload is submitted
- THEN the server MUST reject it with a validation error (`400`) and MUST NOT persist any finiquito row

### Requirement: Causal de Finiquito enumerated catalog

The causal MUST be selected from the enumerated official catalog below. An unselected or out-of-catalog value MUST be rejected. The system MUST validate the selected value against the catalog server-side and MUST NOT accept a free-form causal. The most-frequent causales SHOULD be surfaced first in the selection UI.

The catalog MUST be carried verbatim as the following enumerated values:

- `Art. 159 Num. 1 - Mutuo acuerdo de las partes.`
- `Art. 159 Num. 2 - Renuncia del trabajador.`
- `Art. 159 Num. 3 - Muerte del trabajador.`
- `Art. 159 Num. 4 - Vencimiento del plazo convenido en el contrato.`
- `Art. 159 Num. 5 - Conclusión del trabajo o servicio que dio origen al contrato.`
- `Art. 159 Num. 6 - Caso fortuito o fuerza mayor.`
- `Art. 160 Num. 1 a) - Falta de probidad del trabajador en el desempeño de sus funciones.`
- `Art. 160 Num. 1 b) - Conductas de acoso sexual.`
- `Art. 160 Num. 1 c) - Vías de hecho ejercidas por el trabajador en contra del empleador o de cualquier trabajador que se desempeñe en la misma empresa.`
- `Art. 160 Num. 1 d) - Injurias proferidas por el trabajador al empleador.`
- `Art. 160 Num. 1 e) - Conducta inmoral del trabajador que afecte a la empresa donde se desempeña.`
- `Art. 160 Num. 1 f) - Conductas de acoso laboral.`
- `Art. 160 Num. 2 - Negociaciones que ejecute el trabajador dentro del giro del negocio y que hubieren sido prohibidas por escrito en el respectivo contrato por el empleador.`
- `Art. 160 Num. 3 - No concurrencia del trabajador a sus labores sin causa justificada durante dos días seguidos, dos lunes en el mes o un total de tres días durante igual período de tiempo; asimismo, la falta injustificada, o sin aviso previo de parte del trabajador que tuviere a su cargo una actividad, faena o máquina cuyo abandono o paralización signifique una perturbación grave en la marcha de la obra.`
- `Art. 160 Num. 4 a) - Abandono del trabajo por parte del trabajador, entendiéndose por tal la salida intempestiva e injustificada del trabajador del sitio de la faena y durante las horas de trabajo, sin permiso del empleador o de quien lo represente.`
- `Art. 160 Num. 4 b) - Abandono del trabajo por parte del trabajador, entendiéndose por tal la negativa a trabajar sin causa justificada en las faenas convenidas en el contrato.`
- `Art. 160 Num. 5 - Actos, omisiones o imprudencias temerarias que afecten a la seguridad o al funcionamiento del establecimiento, a la seguridad o a la actividad de los trabajadores, o a la salud de éstos.`
- `Art. 160 Num. 6 - El perjuicio material causado intencionalmente en las instalaciones, maquinarias, herramientas, útiles de trabajo, productos o mercaderías.`
- `Art. 160 Num. 7 - Incumplimiento grave de las obligaciones que impone el contrato.`
- `Art. 161 Num. 1 - Necesidades de la empresa.`
- `Art. 161 Bis - Procedimiento concursal de liquidación de bienes del Empleador.`
- `Art. 161 Num. 2 - Desahucio escrito del empleador`
- `Art. 171 Num. 1 - Auto despido`

- GIVEN the accountant opens the causal selector
- WHEN the options render
- THEN every value in the catalog above is available and the most-frequent causales are surfaced first

- GIVEN a submitted payload whose causal is missing, empty, or not an exact member of the catalog
- WHEN the server validates the payload
- THEN it MUST reject the request (`400`) and MUST NOT persist the finiquito

- GIVEN a submitted payload whose causal is an exact member of the catalog
- WHEN the server validates the payload
- THEN the causal is accepted and persisted verbatim

### Requirement: Detalle a Pagar itemized capture

The finiquito MUST capture a list of "Detalle a Pagar" items. Each item MUST have: a `DJ 1887` boolean flag, a Tributación value constrained to `Tributable` or `No tributable`, a Descripción, and a Monto. Amounts MUST be manual and editable; discounts MUST be entered as negative numbers. The item list MUST contain at least one item.

- GIVEN the accountant is filling the finiquito
- WHEN an item row is added
- THEN the row exposes `DJ 1887` (boolean), Tributación (`Tributable` | `No tributable`), Descripción, and Monto, all editable

- GIVEN an accountant enters a discount as a negative Monto
- WHEN the item is validated
- THEN the negative amount is accepted and preserved (the system MUST NOT coerce it to its absolute value)

- GIVEN a submitted payload with zero items, an item with an empty Descripción, or an item whose Tributación is not `Tributable`/`No tributable`
- WHEN the server validates the payload
- THEN it MUST reject the request (`400`)

### Requirement: Server-side total computation

The system SHALL compute `$ Total Finiquito` as the sum of the item Montos **server-side**, and MUST NOT trust any client-supplied total. The live total shown in the form is presentational only.

- GIVEN a payload carrying items with Montos `[500000, -20000, 150000]` and a client-supplied total of any value
- WHEN the server persists the finiquito
- THEN the stored `$ Total Finiquito` is `630000` regardless of the client value

- GIVEN the accountant edits an item's Monto in the form
- WHEN the edit is applied
- THEN the live `$ Total Finiquito` shown to the accountant updates to the sum of the current item Montos

### Requirement: Footer field capture

The finiquito MUST capture footer fields: Forma de Pago, N° Cheque o Cuotas, and Cantidad liquidaciones adjuntas.

- GIVEN the accountant completes the footer fields
- WHEN the payload is submitted
- THEN `Forma de Pago`, `N° Cheque o Cuotas`, and `Cantidad liquidaciones adjuntas` are accepted and persisted with the finiquito

### Requirement: Finiquito persistence

On generate, the system MUST persist a `Finiquito` domain row, one child `FiniquitoItem` row per Detalle a Pagar item, and a `DocumentoTrabajador` row with `tipo = FINIQUITO` holding the uploaded PDF path. All three writes MUST be performed for a single generate action, and the finiquito MUST be associated with the worker.

- GIVEN a valid captured finiquito with `N` items and a successfully uploaded PDF
- WHEN the generate request completes
- THEN exactly one `Finiquito` row, `N` `FiniquitoItem` rows, and one `DocumentoTrabajador` row with `tipo = FINIQUITO` are created for that worker
- AND the `DocumentoTrabajador` row references the uploaded PDF storage path

- GIVEN the PDF upload or any persistence step fails
- WHEN the generate request is processed
- THEN the request MUST fail with an error and MUST NOT leave a partially-persisted finiquito that lacks its PDF or its items

### Requirement: Finiquito PDF rendering

The system MUST render a legally-shaped finiquito PDF from the persisted finiquito data and upload it to the `worker-documents` storage bucket via the existing storage helper. Spanish legal domain terms inside the PDF (e.g. `Finiquito`, `Detalle a Pagar`, `Tributable`, causal text) are permitted as quoted domain values; the PDF MUST reflect the captured header, the selected causal, the itemized Detalle a Pagar with its `$ Total Finiquito`, and the footer.

- GIVEN a persisted finiquito with header, causal, items, and footer
- WHEN the PDF is rendered and uploaded
- THEN the resulting PDF is a Spanish legal-shaped finiquito document containing the header fields, the causal text verbatim, every item with its Monto, the `$ Total Finiquito`, and the footer fields
- AND the uploaded storage path is the one referenced by the `DocumentoTrabajador(tipo = FINIQUITO)` row

### Requirement: Finiquito listing

The system MUST list the generated finiquitos for a worker in the worker file, alongside the existing documents and vacations listing.

- GIVEN a worker has one or more generated finiquitos
- WHEN the accountant opens the worker file finiquito/document section
- THEN each generated finiquito is listed with enough identifying data to select it for download (e.g. date, causal, total)
- AND a worker with no finiquitos renders an empty state without error

### Requirement: Finiquito download via signed URL

The system MUST serve finiquito downloads through a signed URL, mirroring the existing `vacations/[vacationId]/download` route. The download route MUST enforce company access via `userCompany.findFirst` (SUPER_ADMIN bypassed) and MUST NOT leak another company's document (no IDOR). An unauthenticated request MUST return `401`; an authenticated user without company access MUST return `403`.

- GIVEN an unauthenticated request to the finiquito download route
- WHEN the route is invoked
- THEN it returns `401` and does NOT issue a signed URL

- GIVEN an authenticated user whose company does not match the worker's company (and who is not SUPER_ADMIN)
- WHEN the route is invoked
- THEN it returns `403` and does NOT issue a signed URL

- GIVEN an authenticated user with company access (or SUPER_ADMIN) and a valid finiquito id belonging to the specified worker
- WHEN the route is invoked
- THEN it returns `200` with a signed URL for the finiquito PDF

- GIVEN a finiquito id that does not exist, does not belong to the specified worker, or has no PDF path
- WHEN the route is invoked by an authorized user
- THEN it returns `404`

### Requirement: Explicit non-goals (pure documental v1)

The system MUST NOT perform automatic legal calculation or tax computation in v1. Specifically, v1 MUST NOT compute the 90 UF tope, the 11-year cap, the mes de aviso previo, any recargo, legal indemnización, Impuesto Único, retenciones, or AFC/retention. It MUST NOT retroactively regenerate past finiquitos, and MUST NOT integrate digital signature, legal filing, or DT submission. All amounts are manual and MUST be entered by the accountant.

- GIVEN an accountant enters item amounts
- WHEN the finiquito is generated
- THEN the persisted amounts equal exactly what the accountant entered (subject only to the server-side sum for the total) and no legal/tax amount is injected
- AND the form surfaces a disclaimer that amounts are not computed by the system

## Edge Cases Covered

- Header field exceeding its maximum length: rejected (`400`), nothing persisted.
- Causal missing, empty, or outside the enumerated catalog: rejected.
- Item list empty, item with empty Descripción, or invalid Tributación: rejected.
- Negative Monto (discount): accepted and preserved; included in the server-side sum.
- Client-supplied total differing from the server sum: ignored; stored total is the server sum.
- Download without session: `401`. Download without company access: `403`. Unknown/foreign finiquito: `404`.
- Upload or persistence failure mid-generate: request fails, no partial finiquito left behind.

## Decisions / Tradeoffs

- **Layering over `DocumentoTrabajador`**: a dedicated `Finiquito` table with child `FiniquitoItem` rows plus the usual `DocumentoTrabajador(tipo = FINIQUITO)` row, mirroring the `Vacacion` precedent. Items stay queryable/reportable instead of an opaque JSON blob, at the cost of two new tables and a manual SQL migration.
- **Endpoint strategy**: extend the polymorphic `/api/workers/[id]/documents/generate` route with a `FINIQUITO` branch and add a dedicated `/api/workers/[id]/finiquitos/[finiquitoId]/download` route, rather than a parallel generator — avoids duplicating auth/upload/persist plumbing.
- **Manual vs. automatic amounts**: v1 is documental-only; totals are the accountant's typed Montos. Explicit non-goals prevent the assumption that the system computes topes or legal amounts.
- **DB drift**: the new tables require a manual SQL migration applied in the Supabase SQL Editor before the deploy that references them, per the repo's no-`prisma migrate` convention and the `P2021`/`P2022` history noted in `docs/ROADMAP.md`.
