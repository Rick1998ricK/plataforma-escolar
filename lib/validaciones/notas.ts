import { z } from "zod";

export const CALIFICATIVOS = ["AD", "A", "B", "C"] as const;

// Lo que significa cada calificativo en la escala del CNEB
export const SIGNIFICADO_CALIFICATIVO: Record<(typeof CALIFICATIVOS)[number], string> = {
  AD: "Logro destacado",
  A: "Logro esperado",
  B: "En proceso",
  C: "En inicio",
};

export const esquemaNotas = z.object({
  area_id: z.uuid(),
  seccion_id: z.uuid(),
  periodo_evaluacion_id: z.uuid(),
  filas: z.array(
    z.object({
      matricula_id: z.uuid(),
      calificativo: z.enum(CALIFICATIVOS).nullable(), // null = sin nota (se borra si existia)
      conclusion: z.string().trim().max(500, "Máximo 500 caracteres"),
    }),
  ),
});

export type DatosNotas = z.infer<typeof esquemaNotas>;