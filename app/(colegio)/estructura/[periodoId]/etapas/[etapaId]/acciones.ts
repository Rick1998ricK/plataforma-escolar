"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import type { Permiso } from "@/lib/auth/permisos";
import {
  cambiarEstadoEvaluacion,
  crearArea,
  crearAreasDesdePlantilla,
  crearPeriodoEvaluacion,
  crearPeriodosDesdePlantilla,
  eliminarArea,
  eliminarPeriodoEvaluacion,
  ErrorAcademico,
  guardarAsignaciones,
} from "@/lib/services/academico";
import {
  esquemaArea,
  esquemaPeriodoEvaluacion,
  esquemaPlantillaAreas,
  esquemaPlantillaPeriodos,
} from "@/lib/validaciones/academico";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";

function leer(datos: FormData, campos: string[]) {
  return Object.fromEntries(campos.map((campo) => [campo, String(datos.get(campo) ?? "")]));
}

// Los 4 pasos de siempre, juntos: permiso, validacion, guardar y redibujar
async function ejecutar<T>(
  permiso: Permiso,
  esquema: z.ZodType<T>,
  entrada: unknown,
  valores: Record<string, string>,
  operacion: (colegio_id: string, datos: T) => Promise<string>,
): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso(permiso);
  if (!sesion) return { ok: false, mensaje: "No tienes permiso para hacer esto.", errores: {}, valores };

  const resultado = esquema.safeParse(entrada);
  if (!resultado.success) {
    return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors as Record<string, string[]>, valores };
  }

  try {
    const mensaje = await operacion(sesion.colegio_id, resultado.data);
    revalidatePath("/estructura", "layout");
    return { ok: true, mensaje, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorAcademico) return { ok: false, mensaje: error.message, errores: {}, valores };
    throw error;
  }
}

// ===== Periodos de evaluacion =====

export async function accionPlantillaPeriodos(_previo: EstadoFormulario, datos: FormData) {
  const valores = leer(datos, ["etapa_id", "plantilla_periodos"]);
  return ejecutar(
    "estructura.configurar",
    esquemaPlantillaPeriodos,
    { etapa_id: valores.etapa_id, plantilla: valores.plantilla_periodos },
    valores,
    async (colegio_id, d) => {
      await crearPeriodosDesdePlantilla(colegio_id, d.etapa_id, d.plantilla);
      return "Periodos de evaluación creados";
    },
  );
}

export async function accionCrearPeriodoEvaluacion(_previo: EstadoFormulario, datos: FormData) {
  const valores = leer(datos, ["etapa_id", "nombre_periodo", "fecha_inicio", "fecha_fin"]);
  const resultado = await ejecutar(
    "estructura.configurar",
    esquemaPeriodoEvaluacion,
    { ...valores, nombre: valores.nombre_periodo },
    valores,
    async (colegio_id, d) => {
      await crearPeriodoEvaluacion(colegio_id, d);
      return `"${d.nombre}" creado`;
    },
  );
  // El campo se llama "nombre_periodo" en pantalla: llevamos ahi su error
  if (resultado.errores.nombre) resultado.errores.nombre_periodo = resultado.errores.nombre;
  return resultado;
}

export async function accionEliminarPeriodoEvaluacion(_previo: EstadoFormulario, datos: FormData) {
  return ejecutar("estructura.configurar", z.uuid(), datos.get("id"), {}, async (colegio_id, id) => {
    await eliminarPeriodoEvaluacion(colegio_id, id);
    return "Periodo eliminado";
  });
}

const esquemaEstado = z.object({ id: z.uuid(), estado: z.enum(["abierto", "cerrado"]) });

export async function accionCambiarEstadoEvaluacion(_previo: EstadoFormulario, datos: FormData) {
  const estado = String(datos.get("estado"));
  // Cerrar lo hace coordinacion; reabrir requiere un permiso especial
  const permiso: Permiso = estado === "abierto" ? "notas.reabrir_periodo" : "notas.gestionar";
  return ejecutar(permiso, esquemaEstado, { id: datos.get("id"), estado }, {}, async (colegio_id, d) => {
    await cambiarEstadoEvaluacion(colegio_id, d.id, d.estado);
    return d.estado === "cerrado" ? "Periodo cerrado" : "Periodo reabierto";
  });
}

// ===== Areas =====

export async function accionPlantillaAreas(_previo: EstadoFormulario, datos: FormData) {
  const valores = leer(datos, ["etapa_id", "plantilla_areas"]);
  return ejecutar(
    "estructura.configurar",
    esquemaPlantillaAreas,
    { etapa_id: valores.etapa_id, plantilla: valores.plantilla_areas },
    valores,
    async (colegio_id, d) => {
      const creadas = await crearAreasDesdePlantilla(colegio_id, d.etapa_id, d.plantilla);
      return creadas === 0 ? "Ya tenías todas esas áreas" : `Se crearon ${creadas} áreas`;
    },
  );
}

export async function accionCrearArea(_previo: EstadoFormulario, datos: FormData) {
  const valores = leer(datos, ["etapa_id", "nombre_area"]);
  const resultado = await ejecutar(
    "estructura.configurar",
    esquemaArea,
    { etapa_id: valores.etapa_id, nombre: valores.nombre_area },
    valores,
    async (colegio_id, d) => {
      await crearArea(colegio_id, d.etapa_id, d.nombre);
      return `Área "${d.nombre}" creada`;
    },
  );
  if (resultado.errores.nombre) resultado.errores.nombre_area = resultado.errores.nombre;
  return resultado;
}

export async function accionEliminarArea(_previo: EstadoFormulario, datos: FormData) {
  return ejecutar("estructura.configurar", z.uuid(), datos.get("id"), {}, async (colegio_id, id) => {
    await eliminarArea(colegio_id, id);
    return "Área eliminada";
  });
}

// ===== Asignaciones =====

const esquemaAsignaciones = z.object({
  etapa_id: z.uuid(),
  pares: z.array(z.object({ area_id: z.uuid(), seccion_id: z.uuid(), usuario_id: z.uuid() })),
});

// Cada desplegable se llama "docente:<area_id>:<seccion_id>" y su valor es el docente (o vacio)
export async function accionGuardarAsignaciones(_previo: EstadoFormulario, datos: FormData) {
  const pares = [...datos.entries()]
    .filter(([clave, valor]) => clave.startsWith("docente:") && typeof valor === "string" && valor !== "")
    .map(([clave, valor]) => {
      const [, area_id, seccion_id] = clave.split(":");
      return { area_id, seccion_id, usuario_id: String(valor) };
    });

  return ejecutar(
    "estructura.configurar",
    esquemaAsignaciones,
    { etapa_id: datos.get("etapa_id"), pares },
    {},
    async (colegio_id, d) => {
      await guardarAsignaciones(colegio_id, d.etapa_id, d.pares);
      return "Asignaciones guardadas";
    },
  );
}