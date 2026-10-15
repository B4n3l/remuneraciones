# Design: Finiquito Documental (v1)

## Technical Approach

Pure-documental finiquito: the accountant types every value (header, causal, itemized
"Detalle a Pagar", footer); the server stores a `Finiquito` domain row + child
`FiniquitoItem` rows + the usual `DocumentoTrabajador(tipo = FINIQUITO)` row, renders a
legal-shaped PDF with `@react-pdf/renderer`, uploads it via `uploadWorkerDocument`
(`lib/storage.ts`), and lists it for download through a signed-URL route.

This reuses the exact `Vacaciones` pipeline: UI form → `POST /api/workers/[id]/documents/generate`
with `type: "FINIQUITO"` → `pdf(<FiniquitoTemplate/>).toBlob()` → `uploadWorkerDocument`
→ persist → `prisma.finiquito.findUnique` in a `/finiquitos/[finiquitoId]/download` route.
Per `openspec/config.yaml`, route handlers stay thin; all logic (causal catalog, zod
schemas, total computation) lives in `lib/finiquito/`; the PDF template lives in `lib/pdf/`.

The system performs **no** legal/tax computation: `totalFiniquito` is the arithmetic sum
of the item Montos, computed server-side. Every amount is manual and editable.

## Architecture Decisions

### Decision: Causal representation — `String` column + `lib/` catalog

| Option | Tradeoff | Decision |
|---|---|---|
| Prisma enum `CausalFiniquito` with short codes (`ART_159_N1`) | DB-level closed set, but requires a code→official-text map everywhere and stores an indirection, not the legal sentence the spec requires "verbatim" | Rejected |
| Plain `String` column storing the official causal text verbatim, validated against `lib/finiquito/causales.ts` | Matches spec verbatim requirement and yields the PDF text directly; the set is enforced by zod, not the DB | **Chosen** |

Rationale: the official catalog values are long sentences with spaces, dots, parentheses
and `)` / `-` (e.g. `Art. 159 Num. 1 - Mutuo acuerdo de las partes.`). Prisma enum
identifiers cannot be those strings, and the spec mandates the causal be "accepted and
persisted verbatim" (spec.md:81) and rendered "verbatim" in the PDF (spec.md:138). A
`String` + catalog is the only representation that keeps the stored value and the
rendered value identical with zero mapping. `CAUSALES_FINIQUITO` in
`lib/finiquito/causales.ts` is the single source of truth; the zod schema is built from it.

### Decision: Tributación — Prisma enum `TributacionFiniquito`

| Option | Tradeoff | Decision |
|---|---|---|
| Prisma enum `TRIBUTABLE` / `NO_TRIBUTABLE` | DB-level closed set; short ASCII identifiers unambiguously map to the Spanish labels; tiny label map in `lib/` | **Chosen** |
| Plain `String` constrained by zod | Consistent with causal, but no DB guarantee for a small, stable, closed set | Rejected |

The asymmetry with the causal is principled: tributación is a closed 2-value set whose
domain terms (`Tributable` / `No tributable`) are short and stable, so an enum is safe and
gives a DB-level guarantee. The label mapping (`TRIBUTABLE → "Tributable"`) lives in
`lib/finiquito/tributacion.ts`.

### Decision: Data model — layering over `DocumentoTrabajador`

| Option | Tradeoff | Decision |
|---|---|---|
| Dedicated `Finiquito` + `FiniquitoItem` tables + `DocumentoTrabajador(tipo = FINIQUITO)` | Queryable/reportable items; mirrors the `Vacacion` precedent (domain row + document row w/ `comprobantePath`); costs two tables + a manual SQL migration | **Chosen** |
| Reuse `DocumentoTrabajador(tipo = FINIQUITO)` with a JSON payload | Zero new tables, but unqueryable and drifts from the domain-table pattern | Rejected |

`Finiquito` mirrors `Vacacion` (worker relation, `comprobantePath`, `onDelete: Cascade`);
`FiniquitoItem` is a child owned by `Finiquito`.

### Decision: Endpoint strategy

| Option | Tradeoff | Decision |
|---|---|---|
| Add a `FINIQUITO` branch to the polymorphic `/api/workers/[id]/documents/generate` + a dedicated `/finiquitos/[finiquitoId]/download` route | Reuses auth/upload plumbing; consistent with CONTRATO/VACACIONES/ANEXO | **Chosen** |
| A parallel `/api/workers/[id]/finiquitos` generator route | Duplicates auth/upload/persist for no benefit | Rejected |

### Decision: Transaction boundary for the three writes

The PDF is uploaded **before** the DB transaction (the upload is not transactional and a
signed URL is not needed). The transaction then performs the `DocumentoTrabajador` write
and the `Finiquito` write with nested `FiniquitoItem` creates. If any write fails, the
transaction rolls back and no partially-persisted finiquito remains (spec: persistence
failure scenario). The upload may orphan a file on rollback; that is acceptable for v1 and
noted as a known limitation.

## Prisma Schema Changes

Paste the following into `prisma/schema.prisma`. Naming matches the repo conventions:
PascalCase models, camelCase fields, no `@@map`, `@db.Decimal(12, 2)` for money (as in
`PayrollItem`), plain `String` for text (`benefits String? @db.Text` is the only `@db.Text`
case), `@@index` as in `DocumentoTrabajador`/`Contract`.

Add to `Worker` (after the `documentos DocumentoTrabajador[]` line, schema.prisma:160):

```prisma
  finiquitos      Finiquito[]
```

New models + enum (append after the `TipoDoc` enum / `DocumentoTrabajador` block, ~schema.prisma:205):

```prisma
model Finiquito {
  id                   String   @id @default(cuid())
  workerId             String

  // Header fields
  fuente               Int      @default(20)
  fecha                DateTime
  inicioContrato       DateTime
  finContrato          DateTime
  lugarPrestacion      String
  informacionPagos     String
  formaPago            String
  tipoCuenta           String?
  numeroCuenta         String?
  banco                String?
  justificacionCausal  String
  informacionAdicional String
  retencionJudicial    String?
  representanteLegal   String

  // Causal (official text, validated against lib/finiquito/causales.ts)
  causal               String

  // Footer fields
  numeroChequeCuotas   String?
  cantidadLiquidaciones Int?

  // Computed server-side (sum of item montos); never trusts the client
  totalFiniquito       Decimal  @db.Decimal(12, 2)

  // Uploaded PDF path (mirrors Vacacion.comprobantePath)
  comprobantePath      String?

  createdAt            DateTime @default(now())
  updatedAt            DateTime @updatedAt

  worker               Worker          @relation(fields: [workerId], references: [id], onDelete: Cascade)
  items                FiniquitoItem[]

  @@index([workerId])
}

model FiniquitoItem {
  id           String              @id @default(cuid())
  finiquitoId  String
  dj1887       Boolean             @default(false)
  tributacion  TributacionFiniquito
  descripcion  String
  monto        Decimal             @db.Decimal(12, 2)
  orden        Int                 @default(0)
  createdAt    DateTime            @default(now())

  finiquito    Finiquito           @relation(fields: [finiquitoId], references: [id], onDelete: Cascade)

  @@index([finiquitoId])
}

enum TributacionFiniquito {
  TRIBUTABLE
  NO_TRIBUTABLE
}
```

Note: `TipoDoc.FINIQUITO` already exists (schema.prisma:203), so no `TipoDoc` change is needed.

## Manual SQL Migration

New file `prisma/migrations/add_finiquito.sql`. It MUST be run in the **Supabase SQL
Editor BEFORE deploying the code that references the tables** (repo does not use
`prisma migrate`). The script is idempotent and mirrors the models above.

**Step 0 — run this read-only drift check first** (paste the result; confirms the tables
do not already exist and there is no schema drift):

```sql
-- Read-only: confirm the finiquito tables/enum do not already exist in production.
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('Finiquito', 'FiniquitoItem')
ORDER BY table_name, ordinal_position;

SELECT typname FROM pg_type WHERE typname = 'TributacionFiniquito';
```

**Step 1 — the migration:**

```sql
-- Migración manual: Finiquito + FiniquitoItem + enum TributacionFiniquito
-- Aplicar en el SQL Editor de Supabase ANTES de desplegar el código que los requiere.
-- La tabla DocumentoTrabajador y el valor FINIQUITO del enum TipoDoc ya existen.
-- Script idempotente (se puede correr aunque ya exista; no borra nada).

-- 1) Enum de tributación (coincide con `enum TributacionFiniquito`)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TributacionFiniquito') THEN
    CREATE TYPE "TributacionFiniquito" AS ENUM ('TRIBUTABLE', 'NO_TRIBUTABLE');
  END IF;
END $$;

-- 2) Tabla Finiquito (coincide con `model Finiquito`)
CREATE TABLE IF NOT EXISTS "Finiquito" (
  "id"                    TEXT          NOT NULL,
  "workerId"              TEXT          NOT NULL,
  "fuente"                INTEGER       NOT NULL DEFAULT 20,
  "fecha"                 TIMESTAMP(3)  NOT NULL,
  "inicioContrato"        TIMESTAMP(3)  NOT NULL,
  "finContrato"           TIMESTAMP(3)  NOT NULL,
  "lugarPrestacion"       TEXT          NOT NULL,
  "informacionPagos"      TEXT          NOT NULL,
  "formaPago"             TEXT          NOT NULL,
  "tipoCuenta"            TEXT,
  "numeroCuenta"          TEXT,
  "banco"                 TEXT,
  "justificacionCausal"   TEXT          NOT NULL,
  "informacionAdicional"  TEXT          NOT NULL,
  "retencionJudicial"     TEXT,
  "representanteLegal"    TEXT          NOT NULL,
  "causal"                TEXT          NOT NULL,
  "numeroChequeCuotas"    TEXT,
  "cantidadLiquidaciones" INTEGER,
  "totalFiniquito"        DECIMAL(12,2) NOT NULL,
  "comprobantePath"       TEXT,
  "createdAt"             TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"             TIMESTAMP(3)  NOT NULL,

  CONSTRAINT "Finiquito_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Finiquito_workerId_idx" ON "Finiquito"("workerId");

-- 3) Tabla FiniquitoItem (coincide con `model FiniquitoItem`)
CREATE TABLE IF NOT EXISTS "FiniquitoItem" (
  "id"          TEXT                    NOT NULL,
  "finiquitoId" TEXT                    NOT NULL,
  "dj1887"      BOOLEAN                 NOT NULL DEFAULT false,
  "tributacion" "TributacionFiniquito"  NOT NULL,
  "descripcion" TEXT                    NOT NULL,
  "monto"       DECIMAL(12,2)           NOT NULL,
  "orden"       INTEGER                 NOT NULL DEFAULT 0,
  "createdAt"   TIMESTAMP(3)            NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "FiniquitoItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FiniquitoItem_finiquitoId_idx" ON "FiniquitoItem"("finiquitoId");

-- 4) Foreign keys (solo se agregan si faltan)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Finiquito_workerId_fkey') THEN
    ALTER TABLE "Finiquito" ADD CONSTRAINT "Finiquito_workerId_fkey"
      FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FiniquitoItem_finiquitoId_fkey') THEN
    ALTER TABLE "FiniquitoItem" ADD CONSTRAINT "FiniquitoItem_finiquitoId_fkey"
      FOREIGN KEY ("finiquitoId") REFERENCES "Finiquito"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
```

After applying, regenerate the Prisma client (`prisma generate`, runs on `postinstall` /
`npm run build`).

## `lib/finiquito/` Module

All files are pure data / zod / arithmetic — safe to import from both server routes and
client components (no server-only imports).

### `lib/finiquito/causales.ts`

The 23 official values, verbatim from `spec.md:47-69`, plus the "frequent first" ordering
used by the UI select.

```ts
export const CAUSALES_FINIQUITO = [
  "Art. 159 Num. 1 - Mutuo acuerdo de las partes.",
  "Art. 159 Num. 2 - Renuncia del trabajador.",
  "Art. 159 Num. 3 - Muerte del trabajador.",
  "Art. 159 Num. 4 - Vencimiento del plazo convenido en el contrato.",
  "Art. 159 Num. 5 - Conclusión del trabajo o servicio que dio origen al contrato.",
  "Art. 159 Num. 6 - Caso fortuito o fuerza mayor.",
  "Art. 160 Num. 1 a) - Falta de probidad del trabajador en el desempeño de sus funciones.",
  "Art. 160 Num. 1 b) - Conductas de acoso sexual.",
  "Art. 160 Num. 1 c) - Vías de hecho ejercidas por el trabajador en contra del empleador o de cualquier trabajador que se desempeñe en la misma empresa.",
  "Art. 160 Num. 1 d) - Injurias proferidas por el trabajador al empleador.",
  "Art. 160 Num. 1 e) - Conducta inmoral del trabajador que afecte a la empresa donde se desempeña.",
  "Art. 160 Num. 1 f) - Conductas de acoso laboral.",
  "Art. 160 Num. 2 - Negociaciones que ejecute el trabajador dentro del giro del negocio y que hubieren sido prohibidas por escrito en el respectivo contrato por el empleador.",
  "Art. 160 Num. 3 - No concurrencia del trabajador a sus labores sin causa justificada durante dos días seguidos, dos lunes en el mes o un total de tres días durante igual período de tiempo; asimismo, la falta injustificada, o sin aviso previo de parte del trabajador que tuviere a su cargo una actividad, faena o máquina cuyo abandono o paralización signifique una perturbación grave en la marcha de la obra.",
  "Art. 160 Num. 4 a) - Abandono del trabajo por parte del trabajador, entendiéndose por tal la salida intempestiva e injustificada del trabajador del sitio de la faena y durante las horas de trabajo, sin permiso del empleador o de quien lo represente.",
  "Art. 160 Num. 4 b) - Abandono del trabajo por parte del trabajador, entendiéndose por tal la negativa a trabajar sin causa justificada en las faenas convenidas en el contrato.",
  "Art. 160 Num. 5 - Actos, omisiones o imprudencias temerarias que afecten a la seguridad o al funcionamiento del establecimiento, a la seguridad o a la actividad de los trabajadores, o a la salud de éstos.",
  "Art. 160 Num. 6 - El perjuicio material causado intencionalmente en las instalaciones, maquinarias, herramientas, útiles de trabajo, productos o mercaderías.",
  "Art. 160 Num. 7 - Incumplimiento grave de las obligaciones que impone el contrato.",
  "Art. 161 Num. 1 - Necesidades de la empresa.",
  "Art. 161 Bis - Procedimiento concursal de liquidación de bienes del Empleador.",
  "Art. 161 Num. 2 - Desahucio escrito del empleador",
  "Art. 171 Num. 1 - Auto despido",
] as const;

// Surfaced first in the causal select (most frequent in practice).
export const CAUSALES_FRECUENTES = [
  "Art. 159 Num. 2 - Renuncia del trabajador.",
  "Art. 159 Num. 1 - Mutuo acuerdo de las partes.",
  "Art. 161 Num. 1 - Necesidades de la empresa.",
  "Art. 159 Num. 4 - Vencimiento del plazo convenido en el contrato.",
  "Art. 159 Num. 5 - Conclusión del trabajo o servicio que dio origen al contrato.",
] as const;

// Ordered for the <select>: frequent first, then the remaining catalog order.
export function causalOptionsOrdenadas(): string[] {
  const frecuentes = CAUSALES_FRECUENTES as readonly string[];
  return [
    ...CAUSALES_FRECUENTES,
    ...CAUSALES_FINIQUITO.filter((c) => !frecuentes.includes(c)),
  ];
}
```

### `lib/finiquito/schema.ts`

```ts
import { z } from "zod";
import { CAUSALES_FINIQUITO } from "./causales";

const causalValues = CAUSALES_FINIQUITO as unknown as [string, ...string[]];

export const finiquitoItemSchema = z.object({
  dj1887: z.boolean(),
  tributacion: z.enum(["TRIBUTABLE", "NO_TRIBUTABLE"]),
  descripcion: z.string().trim().min(1, "La descripción es requerida"),
  monto: z.number(), // negatives allowed (discounts); never coerced to abs()
});

export const finiquitoHeaderSchema = z.object({
  fuente: z.number().int().default(20),
  fecha: z.string().min(1, "La fecha es requerida"),
  inicioContrato: z.string().min(1, "El inicio de contrato es requerido"),
  finContrato: z.string().min(1, "El fin de contrato es requerido"),
  lugarPrestacion: z.string().max(200, "Máximo 200 caracteres"),
  informacionPagos: z.string().max(200, "Máximo 200 caracteres"),
  formaPago: z.string().min(1, "La forma de pago es requerida"),
  tipoCuenta: z.string().optional(),
  numeroCuenta: z.string().optional(),
  banco: z.string().optional(),
  justificacionCausal: z.string().max(500, "Máximo 500 caracteres"),
  informacionAdicional: z.string().max(2500, "Máximo 2500 caracteres"),
  retencionJudicial: z.string().optional(),
  representanteLegal: z.string().min(1, "El representante legal es requerido"),
});

export const finiquitoFooterSchema = z.object({
  numeroChequeCuotas: z.string().optional(),
  cantidadLiquidaciones: z.number().int().nonnegative().optional(),
});

export const finiquitoGenerateSchema = z
  .object({
    type: z.literal("FINIQUITO"),
    causal: z.enum(causalValues),
    items: z.array(finiquitoItemSchema).min(1, "Debe agregar al menos un ítem"),
  })
  .merge(finiquitoHeaderSchema)
  .merge(finiquitoFooterSchema);

export type FiniquitoGenerateInput = z.infer<typeof finiquitoGenerateSchema>;
export type FiniquitoItemInput = z.infer<typeof finiquitoItemSchema>;
```

zod strips unknown keys by default, so a client-supplied `totalFiniquito` is silently
dropped (never accepted, never trusted).

### `lib/finiquito/totals.ts`

```ts
export function calcularTotalFiniquito(items: readonly { monto: number }[]): number {
  return items.reduce((acc, item) => acc + item.monto, 0);
}
```

Server recomputes the total with this function; the client value is ignored.

### `lib/finiquito/tributacion.ts`

```ts
export type TributacionValor = "TRIBUTABLE" | "NO_TRIBUTABLE";

export const TRIBUTACION_OPCIONES: { value: TributacionValor; label: string }[] = [
  { value: "TRIBUTABLE", label: "Tributable" },
  { value: "NO_TRIBUTABLE", label: "No tributable" },
];

export function tributacionLabel(value: TributacionValor): string {
  return TRIBUTACION_OPCIONES.find((o) => o.value === value)?.label ?? value;
}
```

## PDF Template — `lib/pdf/finiquito-template.tsx`

`@react-pdf/renderer` component `FiniquitoTemplate`, mirroring
`lib/pdf/vacation-templates.tsx` (same `StyleSheet`, `Document`/`Page`/`View`/`Text`
imports, `Helvetica`, `size="LETTER"`). Spanish legal labels are permitted as quoted
domain values inside the PDF.

```ts
export interface FiniquitoPdfItem {
  dj1887: boolean;
  tributacionLabel: string; // "Tributable" | "No tributable"
  descripcion: string;
  monto: number;
}

export interface FiniquitoPdfData {
  companyName: string;
  companyRut: string;
  workerName: string;
  workerRut: string;
  cargo: string;

  fuente: number;
  fecha: string;            // preformatted PPP
  inicioContrato: string;   // preformatted PPP
  finContrato: string;      // preformatted PPP
  lugarPrestacion: string;
  informacionPagos: string;
  formaPago: string;
  tipoCuenta?: string;
  numeroCuenta?: string;
  banco?: string;
  retencionJudicial?: string;
  representanteLegal: string;

  causal: string;                 // verbatim official text
  justificacionCausal: string;
  informacionAdicional: string;

  items: FiniquitoPdfItem[];
  totalFiniquito: number;
  totalEnPalabras: string;        // numeroEnPalabras(totalFiniquito)

  numeroChequeCuotas?: string;
  cantidadLiquidaciones?: number;

  currentDate: string;            // preformatted PPP
}

export function FiniquitoTemplate({ data }: { data: FiniquitoPdfData }) { /* ... */ }
```

Layout sections (top to bottom):

1. **Header** — company name (`razonSocial`), `RUT: {companyRut}`, centered underlined title
   `FINIQUITO`, subtitle `Código del Trabajo de Chile`.
2. **Employed worker / company data** — label/value rows: empresa, RUT empresa, trabajador,
   RUT trabajador, cargo, `Fuente`, `Fecha`, `Inicio Contrato`, `Fin Contrato`,
   `Lugar Prestación Servicios`, `Información de Pagos`.
3. **Causal** — `Causal de Finiquito` label + the verbatim causal text, then
   `Justificación Causal` text and `Información Adicional`.
4. **Detalle a Pagar table** — header row with columns `DJ 1887` / `Tributación` /
   `Descripción` / `Monto`; one `flexDirection: "row"` per item; `Monto` formatted with
   `Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })`
   (as `anexo-template.tsx:72`). Then a right-aligned `$ Total Finiquito` row and a
   total-in-words line using `numeroEnPalabras(data.totalFiniquito)`.
5. **Footer** — `Forma de Pago`, `N° Cheque o Cuotas` (`numeroChequeCuotas`),
   `Cantidad liquidaciones adjuntas` (`cantidadLiquidaciones`), plus `Retención Judicial`
   when present.
6. **Signatures** — two boxes (Empleador with company RUT / Trabajador with worker name+RUT),
   same `signatureBox` pattern as `vacation-templates.tsx:150-160`.

## API Changes

### `app/api/workers/[id]/documents/generate/route.tsx` (modified)

Add imports (after line 7):

```ts
import { FiniquitoTemplate } from "@/lib/pdf/finiquito-template";
import { finiquitoGenerateSchema } from "@/lib/finiquito/schema";
import { calcularTotalFiniquito } from "@/lib/finiquito/totals";
import { tributacionLabel } from "@/lib/finiquito/tributacion";
```

Insert a new branch at **line 253**, after the `ANEXO` block closes (line 252) and
**before** the final `return NextResponse.json({ error: "Tipo de documento no soportado" }, ...)`
(line 254):

```ts
if (type === "FINIQUITO") {
    const parsed = finiquitoGenerateSchema.safeParse(body);
    if (!parsed.success) {
        return NextResponse.json(
            { error: parsed.error.issues.map(e => e.message).join(", ") },
            { status: 400 }
        );
    }
    const d = parsed.data;

    // Defensive: reject a bordered end date (matches VACACIONES validation).
    if (new Date(d.finContrato) < new Date(d.inicioContrato)) {
        return NextResponse.json(
            { error: "La fecha de fin de contrato no puede ser anterior al inicio" },
            { status: 400 }
        );
    }

    // Server-side total; the client never supplies a trusted total.
    const totalFiniquito = calcularTotalFiniquito(d.items);

    const pdfData = {
        companyName: worker.company.razonSocial,
        companyRut: worker.company.rut,
        workerName: `${worker.nombres} ${worker.apellidoPaterno} ${worker.apellidoMaterno}`,
        workerRut: worker.rut,
        cargo: worker.cargo,
        fuente: d.fuente,
        fecha: format(new Date(d.fecha), "PPP", { locale: es }),
        inicioContrato: format(new Date(d.inicioContrato), "PPP", { locale: es }),
        finContrato: format(new Date(d.finContrato), "PPP", { locale: es }),
        lugarPrestacion: d.lugarPrestacion,
        informacionPagos: d.informacionPagos,
        formaPago: d.formaPago,
        tipoCuenta: d.tipoCuenta || undefined,
        numeroCuenta: d.numeroCuenta || undefined,
        banco: d.banco || undefined,
        retencionJudicial: d.retencionJudicial || undefined,
        representanteLegal: d.representanteLegal,
        causal: d.causal,
        justificacionCausal: d.justificacionCausal,
        informacionAdicional: d.informacionAdicional,
        items: d.items.map((it) => ({
            dj1887: it.dj1887,
            tributacionLabel: tributacionLabel(it.tributacion),
            descripcion: it.descripcion,
            monto: it.monto,
        })),
        totalFiniquito,
        totalEnPalabras: numeroEnPalabras(totalFiniquito),
        numeroChequeCuotas: d.numeroChequeCuotas || undefined,
        cantidadLiquidaciones: d.cantidadLiquidaciones,
        currentDate: format(new Date(), "PPP", { locale: es }),
    };

    const blob = await pdf(<FiniquitoTemplate data={pdfData} />).toBlob();
    const buffer = Buffer.from(await blob.arrayBuffer());

    const fileName = `finiquito_${worker.apellidoPaterno}_${Date.now()}.pdf`;
    const uploadResult = await uploadWorkerDocument(id, buffer, fileName);

    // Three writes in one transaction: DocumentoTrabajador + Finiquito + items.
    const doc = await prisma.$transaction(async (tx) => {
        const documento = await tx.documentoTrabajador.create({
            data: {
                workerId: id,
                nombre: `Finiquito - ${format(new Date(d.fecha), "yyyy-MM-dd")}`,
                tipo: "FINIQUITO",
                storagePath: uploadResult.path,
                tamanioBytes: buffer.length,
                mimeType: "application/pdf",
            },
        });

        await tx.finiquito.create({
            data: {
                workerId: id,
                fuente: d.fuente,
                fecha: new Date(d.fecha),
                inicioContrato: new Date(d.inicioContrato),
                finContrato: new Date(d.finContrato),
                lugarPrestacion: d.lugarPrestacion,
                informacionPagos: d.informacionPagos,
                formaPago: d.formaPago,
                tipoCuenta: d.tipoCuenta || null,
                numeroCuenta: d.numeroCuenta || null,
                banco: d.banco || null,
                justificacionCausal: d.justificacionCausal,
                informacionAdicional: d.informacionAdicional,
                retencionJudicial: d.retencionJudicial || null,
                representanteLegal: d.representanteLegal,
                causal: d.causal,
                numeroChequeCuotas: d.numeroChequeCuotas || null,
                cantidadLiquidaciones: d.cantidadLiquidaciones ?? null,
                totalFiniquito,
                comprobantePath: uploadResult.path,
                items: {
                    create: d.items.map((it, index) => ({
                        dj1887: it.dj1887,
                        tributacion: it.tributacion,
                        descripcion: it.descripcion,
                        monto: it.monto,
                        orden: index,
                    })),
                },
            },
        });

        return documento;
    });

    return NextResponse.json(doc);
}
```

The generate route keeps its existing session-only auth (like every other branch); no
company check is added here (out of scope, noted in Risks).

### `app/api/workers/[id]/finiquitos/[finiquitoId]/download/route.ts` (new)

Direct mirror of `.../vacations/[vacationId]/download/route.ts:11-55`, swapping the model,
the path-param name, and the payload/type check:

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { getWorkerDocumentSignedUrl } from "@/lib/storage";

interface RouteParams {
    params: Promise<{ id: string; finiquitoId: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
    try {
        const session = await auth();
        if (!session) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 });
        }

        const { id, finiquitoId } = await params;

        const finiquito = await prisma.finiquito.findUnique({
            where: { id: finiquitoId },
            include: { worker: { select: { companyId: true } } },
        });

        if (!finiquito || finiquito.workerId !== id || !finiquito.comprobantePath) {
            return NextResponse.json({ error: "Finiquito no encontrado" }, { status: 404 });
        }

        if (session.user.role !== "SUPER_ADMIN") {
            const hasAccess = await prisma.userCompany.findFirst({
                where: { userId: session.user.id, companyId: finiquito.worker.companyId },
            });
            if (!hasAccess) {
                return NextResponse.json({ error: "Sin acceso a esta empresa" }, { status: 403 });
            }
        }

        const url = await getWorkerDocumentSignedUrl(finiquito.comprobantePath);

        return NextResponse.json({
            url,
            nombre: "Finiquito",
            mimeType: "application/pdf",
        });
    } catch (error) {
        console.error("Error downloading finiquito:", error);
        return NextResponse.json({ error: "Error al descargar finiquito" }, { status: 500 });
    }
}
```

## UI

### `app/dashboard/trabajadores/[id]/_components/Finiquito.tsx` (new, `"use client"`)

Props: `{ worker: any; open: boolean; onClose: () => void }`.

- **Header field grid** (two/three columns, Tailwind, same input styles as
  `Vacaciones.tsx:117-157`):
  - `fuente` number input, default `20`.
  - `fecha` date input, default today (`new Date().toISOString().slice(0, 10)`).
  - `inicioContrato`, `finContrato` date inputs (default `inicioContrato` from
    `worker.fechaIngreso`).
  - `lugarPrestacion` text `maxLength={200}`.
  - `informacionPagos` text `maxLength={200}`.
  - `formaPago` select (Transferencia bancaria / Cheque / Efectivo).
  - `tipoCuenta` select (Corriente / Vista / Ahorro — optional).
  - `numeroCuenta` text, `banco` text.
  - `justificacionCausal` textarea `maxLength={500}`.
  - `informacionAdicional` textarea `maxLength={2500}`.
  - `retencionJudicial` text (optional).
  - `representanteLegal` text, default `worker.company.legalRep ?? ""`.
- **Causal select**: options from `causalOptionsOrdenadas()` (frequent first).
- **Detalle a Pagar grid**: dynamic rows. Each row: `dj1887` checkbox, `tributacion`
  select from `TRIBUTACION_OPCIONES`, `descripcion` text, `monto` number input
  (`step="1"`, negatives allowed), remove button (`XMarkIcon`). "Agregar ítem" button
  (`PlusIcon`) appends `{ dj1887:false, tributacion:"NO_TRIBUTABLE", descripcion:"", monto:0 }`.
- **Live total**: `calcularTotalFiniquito(items)` rendered as `$ Total Finiquito` with
  `Intl.NumberFormat("es-CL", ...)`. Purely presentational.
- **Footer fields**: `formaPago` (echo), `numeroChequeCuotas`, `cantidadLiquidaciones`.
- **Disclaimer** (required by spec): a visible note, e.g.
  `"Los montos son ingresados manualmente por el contador. El sistema no calcula topes, recargos, indemnizaciones legales ni impuestos."`
- **Submit**: `POST /api/workers/${worker.id}/documents/generate` with
  `{ type: "FINIQUITO", ...payload }`; on success `router.refresh()` (and `onClose()`).
- **Generated finiquitos list** (always rendered in the tab): `worker.finiquitos.map(...)`
  showing `format(new Date(f.causal? no — createdAt), ...)`, causal and `Number(f.totalFiniquito)`;
  each row a download button hitting
  `/api/workers/${worker.id}/finiquitos/${f.id}/download` (guarded by `f.comprobantePath`).

### `app/dashboard/trabajadores/[id]/_components/DocumentosExtras.tsx` (modified)

Add `const [showFiniquito, setShowFiniquito] = useState(false);` and:
- wire the placeholder button at **lines 44-46**:
  `onClick={() => setShowFiniquito((v) => !v)}`;
- render the capture form: `{showFiniquito && <Finiquito worker={worker} open={showFiniquito} onClose={() => setShowFiniquito(false)} />}`
  immediately after the header `</div>` (line 48), before the documents table.

### `app/dashboard/trabajadores/[id]/page.tsx` (modified)

Add to the worker `include` (after `documentos`, line 33-35):

```ts
finiquitos: {
    orderBy: { createdAt: 'desc' }
},
```

`DocumentosExtras` already receives `serializedWorker` (page.tsx:56), so no prop wiring
change is needed.

## Worker Query / Serialization

`Finiquito.totalFiniquito` and `FiniquitoItem.monto` are Prisma `Decimal`. Client
components MUST NOT receive raw Prisma Decimal objects (documented Decimal bug pattern,
`docs/ROADMAP.md:26` and `:45`). The existing `JSON.parse(JSON.stringify(worker))`
(page.tsx:45) serializes them to strings; `Finiquito.tsx` must `Number(...)` the totals
before formatting/summing. No new server component needs the `include` beyond
`page.tsx`.

## Data Flow

```
Finiquito.tsx form ─POST─► /api/workers/[id]/documents/generate  {type:"FINIQUITO"}
                                     │
                    finiquitoGenerateSchema.safeParse (400 on fail)
                                     │
                    calcularTotalFiniquito(items)  (server total)
                                     │
                    pdf(<FiniquitoTemplate/>).toBlob() ─► uploadWorkerDocument
                                     │
                    prisma.$transaction[ DocumentoTrabajador + Finiquito(+items) ]
                                     │
      page.tsx re-query (include finiquitos) ─► Finiquito.tsx list
                                     │
     GET /finiquitos/[finiquitoId]/download ─► auth → worker match → userCompany → signed URL
```

## File Changes

| File | Action | Description |
|---|---|---|
| `prisma/schema.prisma` | Modify | `Finiquito` + `FiniquitoItem` models, `TributacionFiniquito` enum, `Worker.finiquitos` back-relation |
| `prisma/migrations/add_finiquito.sql` | Create | Manual SQL for Supabase (enum, tables, indexes, FKs) + drift check |
| `lib/finiquito/causales.ts` | Create | 23 official causal strings + frequent-first ordering |
| `lib/finiquito/schema.ts` | Create | zod header/item/footer/generate schemas (length limits, min 1 item) |
| `lib/finiquito/totals.ts` | Create | `calcularTotalFiniquito` server-side sum |
| `lib/finiquito/tributacion.ts` | Create | Enum label map + UI options |
| `lib/pdf/finiquito-template.tsx` | Create | Legal finiquito PDF (`@react-pdf/renderer`) |
| `app/api/workers/[id]/documents/generate/route.tsx` | Modify | `FINIQUITO` branch (validate, render, upload, transactional persist) |
| `app/api/workers/[id]/finiquitos/[finiquitoId]/download/route.ts` | Create | Signed-URL download with company-access check |
| `app/dashboard/trabajadores/[id]/_components/Finiquito.tsx` | Create | Capture form + live total + generated list |
| `app/dashboard/trabajadores/[id]/_components/DocumentosExtras.tsx` | Modify | Wire the placeholder button to the capture form |
| `app/dashboard/trabajadores/[id]/page.tsx` | Modify | `include: { finiquitos: { orderBy: { createdAt: 'desc' } } }` |
| `docs/ROADMAP.md` | Modify | Record completion + the new manual SQL requirement |

## Testing Strategy

No test runner exists (`openspec/config.yaml`, Standard Mode). Verification is build +
lint + type-check + a manual smoke test.

| Layer | What | Approach |
|---|---|---|
| Build | Prisma client + route/component compile | `npm run build` |
| Lint | ESLint clean | `npm run lint` |
| Types | Strict TS | `npx tsc --noEmit` |
| Manual smoke | Create → list → download | Authenticated session; open a worker's Documentos tab → generate a finiquito with ≥1 item (incl. a negative Monto) → confirm PDF, listing, and signed-URL download; confirm a foreign-company user gets 403 |
| DB drift | Tables/enum present before deploy | Run the read-only `information_schema`/`pg_type` queries above before applying SQL |

## DB-Drift Mitigation (P2021 / P2022)

The feature introduces two tables and one enum. If the code ships before the SQL is
applied, the first finiquito throws `P2021` (`Finiquito`/`FiniquitoItem`/`TributacionFiniquito`
does not exist) — the same failure class as the past `Contract`/`ContractType` drift
(`docs/ROADMAP.md:39`). Mitigation, in order:

1. Run the read-only verification query against production and confirm the objects are absent.
2. Apply `add_finiquito.sql` in the Supabase SQL Editor.
3. Re-run the verification query and confirm the tables/enum now exist with the expected columns.
4. Only then deploy the code that references them (push to `main`).

The change is additive-only: no existing column or table is altered, so there is no
`P2022` (missing-column) risk on existing queries.

## Migration / Rollout

1. Run the drift check (read-only).
2. Apply `prisma/migrations/add_finiquito.sql` in the Supabase SQL Editor.
3. Re-run the verification query to confirm.
4. Deploy the code (`npm run build` + `npm run lint` locally first; push to `main`).
5. Smoke-test the full flow.

Rollback (additive-only): `git revert` the deploy commit(s). The unused tables are
harmless; drop them manually (`DROP TABLE "FiniquitoItem"; DROP TABLE "Finiquito";` then
`DROP TYPE "TributacionFiniquito";`) only if a clean schema is required.

## Threat Matrix

N/A — no shell/subprocess/VCS/PR-automation/executable-classification boundary. The
download route's auth + company-access boundary (IDOR, 2026-08-10 fix) is fully specified
by the spec's download scenarios and mirrored from the vacations route.

## Open Questions

1. **`Forma Pago` appears in both the header table (spec.md:23) and the footer requirement
   (spec.md:113).** Design uses a single `formaPago` field, captured once and rendered in
   the PDF footer/payment section. Confirm whether the header intends a second, distinct
   field; if so, a second column is added before APPLY.
2. **`Retención Judicial` type** — spec says only "Optional value" (spec.md:29). Design
   models it as free-text `String?` (holds a monto, a percentage, or a judicial reference).
   If it is strictly monetary, switch to `Decimal? @db.Decimal(12,2)` before APPLY.
3. **"Frequent-first" causal ordering** is a heuristic (`CAUSALES_FRECUENTES`); the exact
   top-5 can be adjusted without schema impact.
