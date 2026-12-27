import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  alumnos,
  areas,
  asignaciones,
  etapas,
  grados,
  matriculas,
  notas,
  periodos_academicos,
  periodos_evaluacion,
  secciones,
  usuarios,
} from "@/lib/db/schema";
import { hoyLima } from "@/lib/utils";
import type { DatosNotas } from "@/lib/validaciones/notas";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).

export class ErrorNotas extends Error {}

const VIGENTES = ["pendiente", "activa"] as const;

// Los cursos (area + seccion) del periodo activo.
// Un docente ve solo los suyos; coordinacion ("todos") ve todos.
export async function listarCursos(colegio_id: string, usuario_id: string, todos: boolean) {
  const base = db
    .select({
      area_id: areas.id,
      area: areas.nombre,
      seccion_id: secciones.id,
      seccion: secciones.nombre,
      grado: grados.nombre,
      etapa: etapas.nombre,
      orden_etapa: etapas.orden,
      orden_grado: grados.orden,
      orden_area: areas.orden,
    })
    .from(areas)
    .innerJoin(etapas, eq(etapas.id, areas.etapa_id))
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
    .innerJoin(grados, eq(grados.etapa_id, etapas.id))
    .innerJoin(secciones, eq(secciones.grado_id, grados.id));

  const condiciones = and(eq(areas.colegio_id, colegio_id), eq(periodos_academicos.estado, "activo"));

  const filas = todos
    ? await base.where(condiciones)
    : await base
        .innerJoin(
          asignaciones,
          and(eq(asignaciones.area_id, areas.id), eq(asignaciones.seccion_id, secciones.id), eq(asignaciones.usuario_id, usuario_id)),
        )
        .where(condiciones);

  // Cuantos alumnos vigentes tiene cada seccion
  const idsSecciones = [...new Set(filas.map((fila) => fila.seccion_id))];
  const alumnosPorSeccion = idsSecciones.length
    ? await db
        .select({ seccion_id: matriculas.seccion_id, total: count() })
        .from(matriculas)
        .where(and(inArray(matriculas.seccion_id, idsSecciones), inArray(matriculas.estado, [...VIGENTES])))
        .groupBy(matriculas.seccion_id)
    : [];

  return filas
    .map((fila) => ({ ...fila, alumnos: alumnosPorSeccion.find((s) => s.seccion_id === fila.seccion_id)?.total ?? 0 }))
    .sort(
      (a, b) =>
        a.orden_etapa - b.orden_etapa ||
        a.orden_grado - b.orden_grado ||
        a.grado.localeCompare(b.grado) ||
        a.seccion.localeCompare(b.seccion) ||
        a.orden_area - b.orden_area,
    );
}

export type Curso = Awaited<ReturnType<typeof listarCursos>>[number];

// El curso: el area y la seccion deben ser del colegio y de la MISMA etapa
export async function obtenerCurso(colegio_id: string, area_id: string, seccion_id: string) {
  const [curso] = await db
    .select({
      area_id: areas.id,
      area: areas.nombre,
      etapa_id: etapas.id,
      etapa: etapas.nombre,
      seccion_id: secciones.id,
      seccion: secciones.nombre,
      grado: grados.nombre,
      periodo_estado: periodos_academicos.estado,
    })
    .from(areas)
    .innerJoin(etapas, eq(etapas.id, areas.etapa_id))
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
    .innerJoin(grados, eq(grados.etapa_id, etapas.id))
    .innerJoin(secciones, eq(secciones.grado_id, grados.id))
    .where(and(eq(areas.id, area_id), eq(secciones.id, seccion_id), eq(areas.colegio_id, colegio_id)))
    .limit(1);
  if (!curso) return null;

  const periodos = await db
    .select({
      id: periodos_evaluacion.id,
      nombre: periodos_evaluacion.nombre,
      fecha_inicio: periodos_evaluacion.fecha_inicio,
      fecha_fin: periodos_evaluacion.fecha_fin,
      estado: periodos_evaluacion.estado,
    })
    .from(periodos_evaluacion)
    .where(and(eq(periodos_evaluacion.etapa_id, curso.etapa_id), eq(periodos_evaluacion.colegio_id, colegio_id)))
    .orderBy(asc(periodos_evaluacion.orden), asc(periodos_evaluacion.fecha_inicio));

  const docentes = await db
    .select({ nombres: usuarios.nombres, apellidos: usuarios.apellidos })
    .from(asignaciones)
    .innerJoin(usuarios, eq(usuarios.id, asignaciones.usuario_id))
    .where(and(eq(asignaciones.area_id, area_id), eq(asignaciones.seccion_id, seccion_id)));

  return { ...curso, periodos, docentes };
}

export type CursoDetalle = NonNullable<Awaited<ReturnType<typeof obtenerCurso>>>;

// El periodo que conviene abrir: el abierto que incluye hoy, o el primer abierto, o el ultimo
export function periodoSugerido(periodos: CursoDetalle["periodos"]) {
  const hoy = hoyLima();
  return (
    periodos.find((p) => p.estado === "abierto" && p.fecha_inicio <= hoy && hoy <= p.fecha_fin) ??
    periodos.find((p) => p.estado === "abierto") ??
    periodos.at(-1) ??
    null
  );
}

// ¿Puede registrar en este curso? Coordinacion siempre; el docente solo si esta asignado
export async function puedeRegistrarEn(
  usuario_id: string,
  area_id: string,
  seccion_id: string,
  gestionaTodo: boolean,
  ejecutor: Pick<typeof db, "select"> = db,
) {
  if (gestionaTodo) return true;
  const [asignada] = await ejecutor
    .select({ total: count() })
    .from(asignaciones)
    .where(
      and(eq(asignaciones.area_id, area_id), eq(asignaciones.seccion_id, seccion_id), eq(asignaciones.usuario_id, usuario_id)),
    );
  return (asignada?.total ?? 0) > 0;
}

// Los alumnos vigentes de la seccion, con su nota de esta area y periodo (si tienen)
export async function listarAlumnosConNotas(colegio_id: string, seccion_id: string, area_id: string, periodo_evaluacion_id: string) {
  return db
    .select({
      matricula_id: matriculas.id,
      nombres: alumnos.nombres,
      apellido_paterno: alumnos.apellido_paterno,
      apellido_materno: alumnos.apellido_materno,
      calificativo: notas.calificativo,
      conclusion: notas.conclusion,
    })
    .from(matriculas)
    .innerJoin(alumnos, eq(alumnos.id, matriculas.alumno_id))
    .leftJoin(
      notas,
      and(
        eq(notas.matricula_id, matriculas.id),
        eq(notas.area_id, area_id),
        eq(notas.periodo_evaluacion_id, periodo_evaluacion_id),
      ),
    )
    .where(
      and(
        eq(matriculas.colegio_id, colegio_id),
        eq(matriculas.seccion_id, seccion_id),
        inArray(matriculas.estado, [...VIGENTES]),
      ),
    )
    .orderBy(asc(alumnos.apellido_paterno), asc(alumnos.apellido_materno), asc(alumnos.nombres));
}

export type AlumnoConNota = Awaited<ReturnType<typeof listarAlumnosConNotas>>[number];

// Guarda todas las notas de la lista de una vez
export async function guardarNotas(colegio_id: string, usuario_id: string, gestionaTodo: boolean, datos: DatosNotas) {
  return db.transaction(async (tx) => {
    // 1. El periodo de evaluacion debe ser de la etapa del area, estar abierto,
    //    y la seccion debe ser de esa misma etapa
    const [contexto] = await tx
      .select({ estado: periodos_evaluacion.estado })
      .from(periodos_evaluacion)
      .innerJoin(areas, eq(areas.etapa_id, periodos_evaluacion.etapa_id))
      .innerJoin(grados, eq(grados.etapa_id, periodos_evaluacion.etapa_id))
      .innerJoin(secciones, eq(secciones.grado_id, grados.id))
      .where(
        and(
          eq(periodos_evaluacion.id, datos.periodo_evaluacion_id),
          eq(periodos_evaluacion.colegio_id, colegio_id),
          eq(areas.id, datos.area_id),
          eq(secciones.id, datos.seccion_id),
        ),
      )
      .for("share", { of: periodos_evaluacion });
    if (!contexto) throw new ErrorNotas("El curso o el periodo no coinciden. Recarga la página.");
    if (contexto.estado === "cerrado") throw new ErrorNotas("Este periodo está cerrado: sus notas ya no se pueden modificar.");

    // 2. ¿Puede registrar en este curso?
    if (!(await puedeRegistrarEn(usuario_id, datos.area_id, datos.seccion_id, gestionaTodo, tx))) {
      throw new ErrorNotas("No tienes asignado este curso.");
    }

    // 3. Todas las matriculas deben ser alumnos vigentes de esta seccion
    const ids = datos.filas.map((fila) => fila.matricula_id);
    if (ids.length === 0) return { guardadas: 0, borradas: 0 };
    const validas = await tx
      .select({ id: matriculas.id })
      .from(matriculas)
      .where(
        and(
          inArray(matriculas.id, ids),
          eq(matriculas.seccion_id, datos.seccion_id),
          eq(matriculas.colegio_id, colegio_id),
          inArray(matriculas.estado, [...VIGENTES]),
        ),
      );
    if (validas.length !== new Set(ids).size) throw new ErrorNotas("La lista de alumnos cambió. Recarga la página.");

    // 4. Guardar: si la nota ya existe se actualiza, si no se crea
    const conNota = datos.filas.filter((fila) => fila.calificativo !== null);
    if (conNota.length > 0) {
      await tx
        .insert(notas)
        .values(
          conNota.map((fila) => ({
            colegio_id,
            matricula_id: fila.matricula_id,
            area_id: datos.area_id,
            periodo_evaluacion_id: datos.periodo_evaluacion_id,
            calificativo: fila.calificativo!,
            conclusion: fila.conclusion || null,
            registrado_por: usuario_id,
          })),
        )
        .onConflictDoUpdate({
          target: [notas.matricula_id, notas.area_id, notas.periodo_evaluacion_id],
          set: {
            calificativo: sql`excluded.calificativo`,
            conclusion: sql`excluded.conclusion`,
            registrado_por: sql`excluded.registrado_por`,
            actualizado_en: sql`now()`,
          },
        });
    }

    // 5. Las que quedaron "sin nota" se borran (si existian)
    const sinNota = datos.filas.filter((fila) => fila.calificativo === null).map((fila) => fila.matricula_id);
    const borradas = sinNota.length
      ? await tx
          .delete(notas)
          .where(
            and(
              inArray(notas.matricula_id, sinNota),
              eq(notas.area_id, datos.area_id),
              eq(notas.periodo_evaluacion_id, datos.periodo_evaluacion_id),
            ),
          )
          .returning({ id: notas.id })
      : [];

    return { guardadas: conNota.length, borradas: borradas.length };
  });
}