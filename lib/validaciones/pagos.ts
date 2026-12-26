import { z } from "zod";
import { aCentimos } from "@/lib/dinero";

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export const TIPOS_CONCEPTO = [
  { valor: "matricula", texto: "Matrícula" },
  { valor: "pension", texto: "Pensión" },
  { valor: "otro", texto: "Otro" },
];

// Texto en soles -> centimos, con mensaje si no es un monto valido
const montoEnSoles = z
  .string()
  .trim()
  .transform((texto, ctx) => {
    const centimos = aCentimos(texto);
    if (centimos === null || centimos <= 0) {
      ctx.addIssue({ code: "custom", message: "Escribe un monto válido, por ejemplo 350 o 350.50" });
      return z.NEVER;
    }
    return centimos;
  });

// "todas" = aplica a todas las etapas (se guarda vacio)
const etapaOpcional = z
  .union([z.literal("todas"), z.uuid()], "Elige la etapa")
  .transform((valor) => (valor === "todas" ? null : valor));

export const esquemaConcepto = z.object({
  periodo_id: z.uuid(),
  nombre: z.string().trim().min(2, "Escribe un nombre").max(60, "Máximo 60 caracteres"),
  tipo: z.enum(["matricula", "pension", "otro"], "Elige el tipo"),
  etapa_id: etapaOpcional,
  monto: montoEnSoles,
  fecha_vencimiento: z.iso.date("Elige la fecha de vencimiento"),
});

export const esquemaPensiones = z
  .object({
    periodo_id: z.uuid(),
    etapa_pension: etapaOpcional,
    monto_pension: montoEnSoles,
    mes_desde: z.coerce.number().int().min(1).max(12),
    mes_hasta: z.coerce.number().int().min(1).max(12),
    dia_vencimiento: z.coerce
      .number("Escribe un día")
      .int("Debe ser un número entero")
      .min(1, "Entre 1 y 31")
      .max(31, "Entre 1 y 31"),
  })
  .refine((datos) => datos.mes_hasta >= datos.mes_desde, {
    message: "El mes final debe ser igual o posterior al inicial",
    path: ["mes_hasta"],
  });

export type DatosConcepto = z.infer<typeof esquemaConcepto>;
export type DatosPensiones = z.infer<typeof esquemaPensiones>;