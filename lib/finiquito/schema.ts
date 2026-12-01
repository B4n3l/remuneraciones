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
