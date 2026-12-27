import { and, asc, eq, inArray } from "drizzle-orm";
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
import { periodoSugerido } from "@/lib/services/notas";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).

const VIGENTES = ["pendiente", "activa"] as const;

type Calificativo = (typeof notas.$inferSelect)["calificativo"];
export type Celda = { calificativo: Calificativo; conclusion: string | null };

// Los periodos de evaluacion y las areas de una etapa, en su orden
async function estructuraDeEtapa(colegio_id: string, etapa_id: string) {
  return Promise.all([
    db
      .select({ id: periodos_evaluacion.id, nombre: periodos_evaluacion.nombre, estado: periodos_evaluacion.estado, fecha_inicio: periodos_evaluacion.fecha_inicio, fecha_fin: periodos_evaluacion.fecha_fin })
      .from(periodos_evaluacion)
      .where(and(eq(periodos_evaluacion.etapa_id, etapa_id), eq(periodos_evaluacion.colegio_id, colegio_id)))
      .orderBy(asc(periodos_evaluacion.orden), asc(periodos_evaluacion.fecha_inicio)),
    db
      .select({ id: areas.id, nombre: areas.nombre })
      .from(areas)
      .where(and(eq(areas.etapa_id, etapa_id), eq(areas.colegio_id, colegio_id)))
      .orderBy(asc(areas.orden), asc(areas.nombre)),
  ]);
}

// ===== Libreta: todas las notas de UNA matricula =====
export async function obtenerLibreta(colegio_id: string, matricula_id: string) {
  const [cabecera] = await db
    .select({
      matricula_id: matriculas.id,
      estado: matriculas.estado,
      periodo: periodos_academicos.nombre,
      etapa_id: etapas.id,
      etapa: etapas.nombre,
      grado: grados.nombre,
      seccion: secciones.nombre,
      alumno: {
        nombres: alumnos.nombres,
        apellido_paterno: alumnos.apellido_paterno,
        apellido_materno: alumnos.apellido_materno,
        tipo_documento: alumnos.tipo_documento,
        numero_documento: alumnos.numero_documento,
        codigo_estudiante: alumnos.codigo_estudiante,
      },
    })
    .from(matriculas)
    .innerJoin(alumnos, eq(alumnos.id, matriculas.alumno_id))
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, matriculas.periodo_id))
    .innerJoin(secciones, eq(secciones.id, matriculas.seccion_id))
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .where(and(eq(matriculas.id, matricula_id), eq(matriculas.colegio_id, colegio_id)))
    .limit(1);
  if (!cabecera) return null;

  const [[periodos, listaAreas], listaNotas] = await Promise.all([
    estructuraDeEtapa(colegio_id, cabecera.etapa_id),
    db
      .select({
        area_id: notas.area_id,
        periodo_evaluacion_id: notas.periodo_evaluacion_id,
        calificativo: notas.calificativo,
        conclusion: notas.conclusion,
      })
      .from(notas)
      .where(and(eq(notas.matricula_id, matricula_id), eq(notas.colegio_id, colegio_id))),
  ]);

  // Cuadro: por cada area, sus notas por periodo -> { [periodo_id]: celda }
  const cuadro = listaAreas.map((area) => ({
    ...area,
    celdas: Object.fromEntries(
      listaNotas
        .filter((nota) => nota.area_id === area.id)
        .map((nota) => [nota.periodo_evaluacion_id, { calificativo: nota.calificativo, conclusion: nota.conclusion }]),
    ) as Record<string, Celda>,
  }));

  return { ...cabecera, periodos, cuadro, totalNotas: listaNotas.length };
}

export type Libreta = NonNullable<Awaited<ReturnType<typeof obtenerLibreta>>>;

// ===== Consolidado: todas las notas de UNA seccion en UN periodo =====

// Las secciones del periodo activo, para elegir cual revisar
export async function listarSeccionesActivas(colegio_id: string) {
  return db
    .select({ id: secciones.id, seccion: secciones.nombre, grado: grados.nombre, etapa: etapas.nombre })
    .from(secciones)
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
    .where(and(eq(secciones.colegio_id, colegio_id), eq(periodos_academicos.estado, "activo")))
    .orderBy(asc(etapas.orden), asc(etapas.nombre), asc(grados.orden), asc(grados.nombre), asc(secciones.nombre));
}

export async function obtenerConsolidado(colegio_id: string, seccion_id: string, periodo_pedido?: string) {
  const [seccion] = await db
    .select({ id: secciones.id, seccion: secciones.nombre, grado: grados.nombre, etapa_id: etapas.id, etapa: etapas.nombre })
    .from(secciones)
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .where(and(eq(secciones.id, seccion_id), eq(secciones.colegio_id, colegio_id)))
    .limit(1);
  if (!seccion) return null;

  const [periodos, listaAreas] = await estructuraDeEtapa(colegio_id, seccion.etapa_id);
  const periodo = periodos.find((p) => p.id === periodo_pedido) ?? periodoSugerido(periodos);

  const [listaAlumnos, docentes] = await Promise.all([
    db
      .select({
        matricula_id: matriculas.id,
        nombres: alumnos.nombres,
        apellido_paterno: alumnos.apellido_paterno,
        apellido_materno: alumnos.apellido_materno,
      })
      .from(matriculas)
      .innerJoin(alumnos, eq(alumnos.id, matriculas.alumno_id))
      .where(
        and(eq(matriculas.colegio_id, colegio_id), eq(matriculas.seccion_id, seccion_id), inArray(matriculas.estado, [...VIGENTES])),
      )
      .orderBy(asc(alumnos.apellido_paterno), asc(alumnos.apellido_materno), asc(alumnos.nombres)),
    db
      .select({ area_id: asignaciones.area_id, nombres: usuarios.nombres, apellidos: usuarios.apellidos })
      .from(asignaciones)
      .innerJoin(usuarios, eq(usuarios.id, asignaciones.usuario_id))
      .where(and(eq(asignaciones.seccion_id, seccion_id), eq(asignaciones.colegio_id, colegio_id))),
  ]);

  const ids = listaAlumnos.map((alumno) => alumno.matricula_id);
  const listaNotas =
    periodo && ids.length
      ? await db
          .select({ matricula_id: notas.matricula_id, area_id: notas.area_id, calificativo: notas.calificativo })
          .from(notas)
          .where(and(eq(notas.periodo_evaluacion_id, periodo.id), inArray(notas.matricula_id, ids)))
      : [];

  // Mapa rapido: "matricula:area" -> calificativo
  const mapa = new Map(listaNotas.map((nota) => [`${nota.matricula_id}:${nota.area_id}`, nota.calificativo]));

  const columnas = listaAreas.map((area) => {
    const registradas = listaAlumnos.filter((alumno) => mapa.has(`${alumno.matricula_id}:${area.id}`)).length;
    return {
      ...area,
      docentes: docentes.filter((d) => d.area_id === area.id).map((d) => `${d.nombres} ${d.apellidos}`),
      faltan: listaAlumnos.length - registradas,
    };
  });

  const filas = listaAlumnos.map((alumno) => ({
    ...alumno,
    notas: listaAreas.map((area) => mapa.get(`${alumno.matricula_id}:${area.id}`) ?? null),
  }));

  return {
    ...seccion,
    periodos,
    periodo,
    columnas,
    filas,
    esperadas: listaAlumnos.length * listaAreas.length,
    registradas: listaNotas.length,
  };
}

export type Consolidado = NonNullable<Awaited<ReturnType<typeof obtenerConsolidado>>>;