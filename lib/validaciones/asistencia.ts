import { z } from "zod";

// Los 4 estados, con su letra para los botones y su texto completo
export const ESTADOS_ASISTENCIA = [
  { valor: "presente", letra: "P", texto: "Presente" },
  { valor: "tarde", letra: "T", texto: "Tarde" },
  { valor: "falta", letra: "F", texto: "Falta" },
  { valor: "justificada", letra: "J", texto: "Falta justificada" },
] as const;

export type EstadoAsistencia = (typeof ESTADOS_ASISTENCIA)[number]["valor"];
const VALORES = ESTADOS_ASISTENCIA.map((estado) => estado.valor) as [EstadoAsistencia, ...EstadoAsistencia[]];

export const esquemaAsistencia = z.object({
  seccion_id: z.uuid(),
  fecha: z.iso.date("Fecha inválida"),
  filas: z
    .array(
      z.object({
        matricula_id: z.uuid(),
        estado: z.enum(VALORES, "Marca el estado de cada alumno"),
        observacion: z.string().trim().max(200, "Máximo 200 caracteres"),
      }),
    )
    .min(1, "No hay alumnos en la lista"),
});

export type DatosAsistencia = z.infer<typeof esquemaAsistencia>;