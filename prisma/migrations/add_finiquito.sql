-- Migración manual: Finiquito + FiniquitoItem + enum TributacionFiniquito
-- Aplicar en el SQL Editor de Supabase ANTES de desplegar el código que los requiere.
-- La tabla DocumentoTrabajador y el valor FINIQUITO del enum TipoDoc ya existen.
-- Script idempotente (se puede correr aunque ya exista; no borra nada).

-- ---------------------------------------------------------------------------
-- Paso 0 (solo lectura, opcional): confirmar que las tablas/enum NO existen aún
-- en producción. Correr y pegar el resultado antes de aplicar la migración.
-- ---------------------------------------------------------------------------
-- SELECT table_name, column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND table_name IN ('Finiquito', 'FiniquitoItem')
-- ORDER BY table_name, ordinal_position;
--
-- SELECT typname FROM pg_type WHERE typname = 'TributacionFiniquito';

-- ---------------------------------------------------------------------------
-- Paso 1: migración (enum + tablas + índices + FKs)
-- ---------------------------------------------------------------------------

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
