import { z } from "zod";

// Areas sugeridas segun el CNEB. Son un punto de partida: cada colegio
// agrega, quita o renombra las suyas, y conviene revisar el programa curricular vigente.
export const PLANTILLAS_AREAS = {
  inicial: {
    texto: "Inicial",
    areas: ["Personal Social", "Psicomotriz", "Comunicación", "Matemática", "Ciencia y Tecnología"],
  },
  primaria: {
    texto: "Primaria",
    areas: [
      "Matemática",
      "Comunicación",
      "Inglés",
      "Personal Social",
      "Arte y Cultura",
      "Ciencia y Tecnología",
      "Educación Física",
      "Educación Religiosa",
    ],
  },
  secundaria: {
    texto: "Secundaria",
    areas: [
      "Matemática",
      "Comunicación",
      "Inglés",
      "Arte y Cultura",
      "Ciencias Sociales",
      "Desarrollo Personal, Ciudadanía y Cívica",
      "Educación Física",
      "Educación Religiosa",
      "Ciencia y Tecnología",
      "Educación para el Trabajo",
    ],
  },
  eba_avanzado: {
    texto: "EBA · Ciclo Avanzado",
    areas: [
      "Matemática",
      "Comunicación",
      "Inglés",
      "Ciencia, Tecnología y Salud",
      "Desarrollo Personal y Ciudadano",
      "Educación para el Trabajo",
      "Educación Religiosa",
    ],
  },
} as const;

export const PLANTILLAS_PERIODOS = {
  bimestres: { texto: "4 bimestres", partes: 4, nombre: "Bimestre" },
  trimestres: { texto: "3 trimestres", partes: 3, nombre: "Trimestre" },
  semestres: { texto: "2 semestres", partes: 2, nombre: "Semestre" },
} as const;

export const esquemaPlantillaPeriodos = z.object({
  etapa_id: z.uuid(),
  plantilla: z.enum(Object.keys(PLANTILLAS_PERIODOS) as [keyof typeof PLANTILLAS_PERIODOS], "Elige una opción"),
});

export const esquemaPeriodoEvaluacion = z
  .object({
    etapa_id: z.uuid(),
    nombre: z.string().trim().min(2, "Escribe un nombre").max(40, "Máximo 40 caracteres"),
    fecha_inicio: z.iso.date("Elige la fecha de inicio"),
    fecha_fin: z.iso.date("Elige la fecha de fin"),
  })
  .refine((datos) => datos.fecha_fin > datos.fecha_inicio, {
    message: "La fecha de fin debe ser posterior a la de inicio",
    path: ["fecha_fin"],
  });

export const esquemaPlantillaAreas = z.object({
  etapa_id: z.uuid(),
  plantilla: z.enum(Object.keys(PLANTILLAS_AREAS) as [keyof typeof PLANTILLAS_AREAS], "Elige una opción"),
});

export const esquemaArea = z.object({
  etapa_id: z.uuid(),
  nombre: z.string().trim().min(2, "Escribe un nombre").max(60, "Máximo 60 caracteres"),
});

export type DatosPeriodoEvaluacion = z.infer<typeof esquemaPeriodoEvaluacion>;