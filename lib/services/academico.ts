import { and, asc, count, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  areas,
  asignaciones,
  etapas,
  grados,
  notas,
  periodos_academicos,
  periodos_evaluacion,
  rol_permisos,
  secciones,
  usuario_roles,
  usuarios,
} from "@/lib/db/schema";
import {
  PLANTILLAS_AREAS,
  PLANTILLAS_PERIODOS,
  type DatosPeriodoEvaluacion,
} from "@/lib/validaciones/academico";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).

export class ErrorAcademico extends Error {}

type Transaccion = Parameters<Parameters<typeof db.transaction>[0]>[0];

// ===== Lectura =====

// La etapa con su periodo academico y sus secciones (ordenadas por grado)
export async function obtenerEtapa(colegio_id: string, etapa_id: string) {
  const [etapa] = await db
    .select({
      id: etapas.id,
      nombre: etapas.nombre,
      modalidad: etapas.modalidad,
      periodo_id: periodos_academicos.id,
      periodo: periodos_academicos.nombre,
      periodo_inicio: periodos_academicos.fecha_inicio,
      periodo_fin: periodos_academicos.fecha_fin,
      periodo_estado: periodos_academicos.estado,
    })
    .from(etapas)
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
    .where(and(eq(etapas.id, etapa_id), eq(etapas.colegio_id, colegio_id)))
    .limit(1);
  if (!etapa) return null;

  const listaSecciones = await db
    .select({ id: secciones.id, seccion: secciones.nombre, grado: grados.nombre })
    .from(secciones)
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .where(and(eq(grados.etapa_id, etapa_id), eq(secciones.colegio_id, colegio_id)))
    .orderBy(asc(grados.orden), asc(grados.nombre), asc(secciones.nombre));

  return { ...etapa, secciones: listaSecciones };
}

export type EtapaAcademica = NonNullable<Awaited<ReturnType<typeof obtenerEtapa>>>;

export async function listarPeriodosEvaluacion(colegio_id: string, etapa_id: string) {
  const conNotas = db
    .select({ periodo_evaluacion_id: notas.periodo_evaluacion_id, total: count().as("total") })
    .from(notas)
    .where(eq(notas.colegio_id, colegio_id))
    .groupBy(notas.periodo_evaluacion_id)
    .as("con_notas");

  return db
    .select({
      id: periodos_evaluacion.id,
      nombre: periodos_evaluacion.nombre,
      fecha_inicio: periodos_evaluacion.fecha_inicio,
      fecha_fin: periodos_evaluacion.fecha_fin,
      estado: periodos_evaluacion.estado,
      notas: sql<number>`coalesce(${conNotas.total}, 0)`.mapWith(Number),
    })
    .from(periodos_evaluacion)
    .leftJoin(conNotas, eq(conNotas.periodo_evaluacion_id, periodos_evaluacion.id))
    .where(and(eq(periodos_evaluacion.colegio_id, colegio_id), eq(periodos_evaluacion.etapa_id, etapa_id)))
    .orderBy(asc(periodos_evaluacion.orden), asc(periodos_evaluacion.fecha_inicio));
}

export async function listarAreas(colegio_id: string, etapa_id: string) {
  const conNotas = db
    .select({ area_id: notas.area_id, total: count().as("total") })
    .from(notas)
    .where(eq(notas.colegio_id, colegio_id))
    .groupBy(notas.area_id)
    .as("con_notas");

  return db
    .select({
      id: areas.id,
      nombre: areas.nombre,
      notas: sql<number>`coalesce(${conNotas.total}, 0)`.mapWith(Number),
    })
    .from(areas)
    .leftJoin(conNotas, eq(conNotas.area_id, areas.id))
    .where(and(eq(areas.colegio_id, colegio_id), eq(areas.etapa_id, etapa_id)))
    .orderBy(asc(areas.orden), asc(areas.nombre));
}

// Docentes: usuarios activos con el permiso de registrar notas.
// Recibe "ejecutor" para poder usarse dentro de una transaccion.
export async function listarDocentes(colegio_id: string, ejecutor: Pick<typeof db, "selectDistinct"> = db) {
  return ejecutor
    .selectDistinct({ id: usuarios.id, nombres: usuarios.nombres, apellidos: usuarios.apellidos })
    .from(usuarios)
    .innerJoin(usuario_roles, eq(usuario_roles.usuario_id, usuarios.id))
    .innerJoin(rol_permisos, eq(rol_permisos.rol_id, usuario_roles.rol_id))
    .where(
      and(
        eq(usuarios.colegio_id, colegio_id),
        eq(usuarios.activo, true),
        eq(rol_permisos.permiso, "notas.registrar"),
      ),
    )
    .orderBy(asc(usuarios.apellidos), asc(usuarios.nombres));
}

export async function listarAsignaciones(colegio_id: string, etapa_id: string) {
  return db
    .select({ area_id: asignaciones.area_id, seccion_id: asignaciones.seccion_id, usuario_id: asignaciones.usuario_id })
    .from(asignaciones)
    .innerJoin(areas, eq(areas.id, asignaciones.area_id))
    .where(and(eq(asignaciones.colegio_id, colegio_id), eq(areas.etapa_id, etapa_id)));
}

// ===== Escritura =====

// La etapa debe ser del colegio y su periodo academico no debe estar cerrado
async function etapaEditable(tx: Transaccion, colegio_id: string, etapa_id: string) {
  const [etapa] = await tx
    .select({
      periodo_inicio: periodos_academicos.fecha_inicio,
      periodo_fin: periodos_academicos.fecha_fin,
      periodo_estado: periodos_academicos.estado,
    })
    .from(etapas)
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
    .where(and(eq(etapas.id, etapa_id), eq(etapas.colegio_id, colegio_id)));
  if (!etapa) throw new ErrorAcademico("No encontramos esa etapa. Recarga la página.");
  if (etapa.periodo_estado === "cerrado") throw new ErrorAcademico("El periodo está cerrado y no se puede modificar.");
  return etapa;
}

const ROMANOS = ["I", "II", "III", "IV", "V", "VI"];

function sumarDias(fecha: string, dias: number) {
  const valor = new Date(`${fecha}T00:00:00Z`);
  valor.setUTCDate(valor.getUTCDate() + dias);
  return valor.toISOString().slice(0, 10);
}

// Reparte las fechas del periodo academico en partes casi iguales
function dividirPeriodo(inicio: string, fin: string, partes: number, nombre: string) {
  const totalDias = (Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86_400_000 + 1;
  const largo = Math.floor(totalDias / partes);
  return Array.from({ length: partes }, (_, indice) => {
    const desde = sumarDias(inicio, indice * largo);
    const hasta = indice === partes - 1 ? fin : sumarDias(desde, largo - 1);
    return { nombre: `${ROMANOS[indice]} ${nombre}`, fecha_inicio: desde, fecha_fin: hasta };
  });
}

async function insertarPeriodos(
  tx: Transaccion,
  colegio_id: string,
  etapa_id: string,
  nuevos: { nombre: string; fecha_inicio: string; fecha_fin: string }[],
) {
  const etapa = await etapaEditable(tx, colegio_id, etapa_id);

  for (const nuevo of nuevos) {
    if (nuevo.fecha_inicio < etapa.periodo_inicio || nuevo.fecha_fin > etapa.periodo_fin) {
      throw new ErrorAcademico(`"${nuevo.nombre}" queda fuera de las fechas del periodo académico.`);
    }
    // Dos periodos de evaluacion de la misma etapa no pueden cruzarse
    const [cruce] = await tx
      .select({ nombre: periodos_evaluacion.nombre })
      .from(periodos_evaluacion)
      .where(
        and(
          eq(periodos_evaluacion.etapa_id, etapa_id),
          lte(periodos_evaluacion.fecha_inicio, nuevo.fecha_fin),
          gte(periodos_evaluacion.fecha_fin, nuevo.fecha_inicio),
        ),
      )
      .limit(1);
    if (cruce) throw new ErrorAcademico(`"${nuevo.nombre}" se cruza con "${cruce.nombre}".`);
  }

  const [ultimo] = await tx
    .select({ total: count() })
    .from(periodos_evaluacion)
    .where(eq(periodos_evaluacion.etapa_id, etapa_id));
  await tx.insert(periodos_evaluacion).values(
    nuevos.map((nuevo, indice) => ({ colegio_id, etapa_id, orden: (ultimo?.total ?? 0) + indice + 1, ...nuevo })),
  );
}

export async function crearPeriodosDesdePlantilla(colegio_id: string, etapa_id: string, plantilla: keyof typeof PLANTILLAS_PERIODOS) {
  await db.transaction(async (tx) => {
    const etapa = await etapaEditable(tx, colegio_id, etapa_id);
    const { partes, nombre } = PLANTILLAS_PERIODOS[plantilla];
    await insertarPeriodos(tx, colegio_id, etapa_id, dividirPeriodo(etapa.periodo_inicio, etapa.periodo_fin, partes, nombre));
  });
}

export async function crearPeriodoEvaluacion(colegio_id: string, datos: DatosPeriodoEvaluacion) {
  await db.transaction(async (tx) => {
    await insertarPeriodos(tx, colegio_id, datos.etapa_id, [
      { nombre: datos.nombre, fecha_inicio: datos.fecha_inicio, fecha_fin: datos.fecha_fin },
    ]);
  });
}

export async function eliminarPeriodoEvaluacion(colegio_id: string, periodo_evaluacion_id: string) {
  await db.transaction(async (tx) => {
    const [periodo] = await tx
      .select({ etapa_id: periodos_evaluacion.etapa_id })
      .from(periodos_evaluacion)
      .where(and(eq(periodos_evaluacion.id, periodo_evaluacion_id), eq(periodos_evaluacion.colegio_id, colegio_id)));
    if (!periodo) throw new ErrorAcademico("No encontramos ese periodo de evaluación.");
    await etapaEditable(tx, colegio_id, periodo.etapa_id);

    const [usadas] = await tx.select({ total: count() }).from(notas).where(eq(notas.periodo_evaluacion_id, periodo_evaluacion_id));
    if ((usadas?.total ?? 0) > 0) throw new ErrorAcademico("No se puede eliminar: ya tiene notas registradas.");
    await tx.delete(periodos_evaluacion).where(eq(periodos_evaluacion.id, periodo_evaluacion_id));
  });
}

// Abrir o cerrar un periodo de evaluacion (cerrado = nadie modifica sus notas)
export async function cambiarEstadoEvaluacion(colegio_id: string, periodo_evaluacion_id: string, estado: "abierto" | "cerrado") {
  const cambiados = await db
    .update(periodos_evaluacion)
    .set({ estado })
    .where(and(eq(periodos_evaluacion.id, periodo_evaluacion_id), eq(periodos_evaluacion.colegio_id, colegio_id)))
    .returning({ id: periodos_evaluacion.id });
  if (cambiados.length === 0) throw new ErrorAcademico("No encontramos ese periodo de evaluación.");
}

// Crea las areas que falten; las que ya existen con ese nombre se saltan
async function insertarAreas(tx: Transaccion, colegio_id: string, etapa_id: string, nombres: readonly string[]) {
  await etapaEditable(tx, colegio_id, etapa_id);
  const [total] = await tx.select({ total: count() }).from(areas).where(eq(areas.etapa_id, etapa_id));
  const creadas = await tx
    .insert(areas)
    .values(nombres.map((nombre, indice) => ({ colegio_id, etapa_id, nombre, orden: (total?.total ?? 0) + indice + 1 })))
    .onConflictDoNothing({ target: [areas.etapa_id, areas.nombre] })
    .returning({ id: areas.id });
  return creadas.length;
}

export async function crearAreasDesdePlantilla(colegio_id: string, etapa_id: string, plantilla: keyof typeof PLANTILLAS_AREAS) {
  return db.transaction((tx) => insertarAreas(tx, colegio_id, etapa_id, PLANTILLAS_AREAS[plantilla].areas));
}

export async function crearArea(colegio_id: string, etapa_id: string, nombre: string) {
  const creadas = await db.transaction((tx) => insertarAreas(tx, colegio_id, etapa_id, [nombre]));
  if (creadas === 0) throw new ErrorAcademico("Ya existe un área con ese nombre en esta etapa.");
}

export async function eliminarArea(colegio_id: string, area_id: string) {
  await db.transaction(async (tx) => {
    const [area] = await tx
      .select({ etapa_id: areas.etapa_id })
      .from(areas)
      .where(and(eq(areas.id, area_id), eq(areas.colegio_id, colegio_id)));
    if (!area) throw new ErrorAcademico("No encontramos esa área.");
    await etapaEditable(tx, colegio_id, area.etapa_id);

    const [usadas] = await tx.select({ total: count() }).from(notas).where(eq(notas.area_id, area_id));
    if ((usadas?.total ?? 0) > 0) throw new ErrorAcademico("No se puede eliminar: ya tiene notas registradas.");
    await tx.delete(areas).where(eq(areas.id, area_id));
  });
}

// Reemplaza todas las asignaciones de la etapa por las nuevas.
// Cada par area + seccion tiene a lo mas un docente.
export async function guardarAsignaciones(
  colegio_id: string,
  etapa_id: string,
  pares: { area_id: string; seccion_id: string; usuario_id: string }[],
) {
  await db.transaction(async (tx) => {
    await etapaEditable(tx, colegio_id, etapa_id);

    const idsAreas = (
      await tx.select({ id: areas.id }).from(areas).where(and(eq(areas.etapa_id, etapa_id), eq(areas.colegio_id, colegio_id)))
    ).map((fila) => fila.id);
    const idsSecciones = (
      await tx
        .select({ id: secciones.id })
        .from(secciones)
        .innerJoin(grados, eq(grados.id, secciones.grado_id))
        .where(and(eq(grados.etapa_id, etapa_id), eq(secciones.colegio_id, colegio_id)))
    ).map((fila) => fila.id);
    const idsDocentes = (await listarDocentes(colegio_id, tx)).map((docente) => docente.id);

    // Todo lo que llega debe ser de esta etapa y de un docente activo del colegio
    for (const par of pares) {
      if (!idsAreas.includes(par.area_id) || !idsSecciones.includes(par.seccion_id)) {
        throw new ErrorAcademico("Algún área o sección no pertenece a esta etapa. Recarga la página.");
      }
      if (!idsDocentes.includes(par.usuario_id)) {
        throw new ErrorAcademico("Algún docente elegido no está activo o no puede registrar notas.");
      }
    }

    if (idsAreas.length > 0) await tx.delete(asignaciones).where(inArray(asignaciones.area_id, idsAreas));
    if (pares.length > 0) await tx.insert(asignaciones).values(pares.map((par) => ({ ...par, colegio_id })));
  });
}