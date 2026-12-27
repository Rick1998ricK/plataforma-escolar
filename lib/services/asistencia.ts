import { and, asc, count, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { alumnos, asistencias, etapas, grados, matriculas, periodos_academicos, secciones } from "@/lib/db/schema";
import { hoyLima } from "@/lib/utils";
import type { DatosAsistencia, EstadoAsistencia } from "@/lib/validaciones/asistencia";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).

export class ErrorAsistencia extends Error {}

const VIGENTES = ["pendiente", "activa"] as const;

// Quienes deben aparecer en la lista de un dia: matriculas vigentes de la seccion
// que ya estaban matriculadas ese dia (un alumno nuevo no aparece en dias anteriores)
function enListaDelDia(colegio_id: string, seccion_id: string, fecha: string) {
  return and(
    eq(matriculas.colegio_id, colegio_id),
    eq(matriculas.seccion_id, seccion_id),
    inArray(matriculas.estado, [...VIGENTES]),
    lte(matriculas.fecha_matricula, fecha),
  );
}

// Las secciones del periodo activo, con cuantos alumnos tienen asistencia ese dia
export async function listarSeccionesAsistencia(colegio_id: string, fecha: string) {
  const lista = await db
    .select({ id: secciones.id, seccion: secciones.nombre, grado: grados.nombre, etapa: etapas.nombre })
    .from(secciones)
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
    .where(and(eq(secciones.colegio_id, colegio_id), eq(periodos_academicos.estado, "activo")))
    .orderBy(asc(etapas.orden), asc(etapas.nombre), asc(grados.orden), asc(grados.nombre), asc(secciones.nombre));
  if (lista.length === 0) return [];

  const ids = lista.map((seccion) => seccion.id);
  const [totales, registrados] = await Promise.all([
    db
      .select({ seccion_id: matriculas.seccion_id, total: count() })
      .from(matriculas)
      .where(and(eq(matriculas.colegio_id, colegio_id), inArray(matriculas.seccion_id, ids), inArray(matriculas.estado, [...VIGENTES])))
      .groupBy(matriculas.seccion_id),
    db
      .select({ seccion_id: matriculas.seccion_id, total: count() })
      .from(asistencias)
      .innerJoin(matriculas, eq(matriculas.id, asistencias.matricula_id))
      .where(and(eq(asistencias.colegio_id, colegio_id), eq(asistencias.fecha, fecha), inArray(matriculas.seccion_id, ids)))
      .groupBy(matriculas.seccion_id),
  ]);

  return lista.map((seccion) => ({
    ...seccion,
    alumnos: totales.find((t) => t.seccion_id === seccion.id)?.total ?? 0,
    registrados: registrados.find((r) => r.seccion_id === seccion.id)?.total ?? 0,
  }));
}

// La seccion con las fechas de su periodo academico (para saber que dias se puede pasar lista)
export async function obtenerSeccionAsistencia(colegio_id: string, seccion_id: string) {
  const [seccion] = await db
    .select({
      id: secciones.id,
      seccion: secciones.nombre,
      grado: grados.nombre,
      etapa: etapas.nombre,
      periodo_estado: periodos_academicos.estado,
      periodo_inicio: periodos_academicos.fecha_inicio,
      periodo_fin: periodos_academicos.fecha_fin,
    })
    .from(secciones)
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
    .where(and(eq(secciones.id, seccion_id), eq(secciones.colegio_id, colegio_id)))
    .limit(1);
  return seccion ?? null;
}

export type SeccionAsistencia = NonNullable<Awaited<ReturnType<typeof obtenerSeccionAsistencia>>>;

// ¿Se puede pasar lista ese dia? Periodo activo, dentro de sus fechas y no en el futuro
export function motivoFechaNoEditable(seccion: SeccionAsistencia, fecha: string) {
  if (seccion.periodo_estado !== "activo") return "El periodo académico de esta sección no está activo.";
  if (fecha > hoyLima()) return "No se puede registrar asistencia de días que aún no llegan.";
  if (fecha < seccion.periodo_inicio || fecha > seccion.periodo_fin) return "Esta fecha está fuera del periodo académico.";
  return null;
}

// La lista del dia: cada alumno con su asistencia (si ya se registro)
export async function listarAsistenciaDelDia(colegio_id: string, seccion_id: string, fecha: string) {
  return db
    .select({
      matricula_id: matriculas.id,
      nombres: alumnos.nombres,
      apellido_paterno: alumnos.apellido_paterno,
      apellido_materno: alumnos.apellido_materno,
      estado: asistencias.estado,
      observacion: asistencias.observacion,
    })
    .from(matriculas)
    .innerJoin(alumnos, eq(alumnos.id, matriculas.alumno_id))
    .leftJoin(asistencias, and(eq(asistencias.matricula_id, matriculas.id), eq(asistencias.fecha, fecha)))
    .where(enListaDelDia(colegio_id, seccion_id, fecha))
    .orderBy(asc(alumnos.apellido_paterno), asc(alumnos.apellido_materno), asc(alumnos.nombres));
}

export type AlumnoAsistencia = Awaited<ReturnType<typeof listarAsistenciaDelDia>>[number];

// Guarda la lista completa de un dia (crea o actualiza)
export async function guardarAsistencia(colegio_id: string, usuario_id: string, datos: DatosAsistencia) {
  const seccion = await obtenerSeccionAsistencia(colegio_id, datos.seccion_id);
  if (!seccion) throw new ErrorAsistencia("La sección no existe.");
  const motivo = motivoFechaNoEditable(seccion, datos.fecha);
  if (motivo) throw new ErrorAsistencia(motivo);

  return db.transaction(async (tx) => {
    // Todas las matriculas deben ser de la lista de ese dia
    const ids = datos.filas.map((fila) => fila.matricula_id);
    const validas = await tx
      .select({ id: matriculas.id })
      .from(matriculas)
      .where(and(inArray(matriculas.id, ids), enListaDelDia(colegio_id, datos.seccion_id, datos.fecha)));
    if (validas.length !== new Set(ids).size) throw new ErrorAsistencia("La lista de alumnos cambió. Recarga la página.");

    await tx
      .insert(asistencias)
      .values(
        datos.filas.map((fila) => ({
          colegio_id,
          matricula_id: fila.matricula_id,
          fecha: datos.fecha,
          estado: fila.estado,
          observacion: fila.observacion || null,
          registrado_por: usuario_id,
        })),
      )
      .onConflictDoUpdate({
        target: [asistencias.matricula_id, asistencias.fecha],
        set: {
          estado: sql`excluded.estado`,
          observacion: sql`excluded.observacion`,
          registrado_por: sql`excluded.registrado_por`,
          actualizado_en: sql`now()`,
        },
      });

    return datos.filas.length;
  });
}

// Resumen para la ficha del alumno: cuantos dias de cada estado y las ultimas inasistencias
export async function resumenAsistencia(colegio_id: string, matricula_id: string) {
  const condicion = and(eq(asistencias.matricula_id, matricula_id), eq(asistencias.colegio_id, colegio_id));
  const [conteo, ultimas] = await Promise.all([
    db.select({ estado: asistencias.estado, total: count() }).from(asistencias).where(condicion).groupBy(asistencias.estado),
    db
      .select({ fecha: asistencias.fecha, estado: asistencias.estado, observacion: asistencias.observacion })
      .from(asistencias)
      .where(and(condicion, inArray(asistencias.estado, ["tarde", "falta", "justificada"])))
      .orderBy(desc(asistencias.fecha))
      .limit(8),
  ]);

  const totales = { presente: 0, tarde: 0, falta: 0, justificada: 0 } as Record<EstadoAsistencia, number>;
  for (const fila of conteo) totales[fila.estado] = fila.total;
  const dias = totales.presente + totales.tarde + totales.falta + totales.justificada;
  // Asistio = presente o tarde
  const porcentaje = dias ? Math.round(((totales.presente + totales.tarde) / dias) * 100) : null;

  return { totales, dias, porcentaje, ultimas };
}