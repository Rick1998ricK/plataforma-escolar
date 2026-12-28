import { and, asc, count, desc, eq, inArray, max, min } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  asistencias,
  conceptos_pago,
  etapas,
  grados,
  matriculas,
  periodos_academicos,
  periodos_evaluacion,
  secciones,
} from "@/lib/db/schema";
import { formatearFecha } from "@/lib/utils";
import type { DatosPeriodo, Nivel } from "@/lib/validaciones/estructura";

// Toda funcion recibe colegio_id y filtra por el: Drizzle usa la llave maestra
// y el guardia RLS no lo revisa, asi que el filtro lo ponemos nosotros.

// ===== Periodos =====

export async function listarPeriodos(colegio_id: string) {
  return db
    .select()
    .from(periodos_academicos)
    .where(eq(periodos_academicos.colegio_id, colegio_id))
    .orderBy(desc(periodos_academicos.fecha_inicio), asc(periodos_academicos.nombre));
}

export async function obtenerPeriodo(colegio_id: string, periodo_id: string) {
  const [periodo] = await db
    .select()
    .from(periodos_academicos)
    .where(and(eq(periodos_academicos.id, periodo_id), eq(periodos_academicos.colegio_id, colegio_id)))
    .limit(1);
  return periodo ?? null;
}

export async function crearPeriodo(colegio_id: string, datos: DatosPeriodo) {
  const [periodo] = await db
    .insert(periodos_academicos)
    .values({ colegio_id, ...datos })
    .returning({ id: periodos_academicos.id });
  return periodo;
}

// Solo se permiten dos cambios: planificado -> activo, y activo -> cerrado
const CAMBIOS_PERMITIDOS = { activo: "planificado", cerrado: "activo" } as const;

export async function cambiarEstadoPeriodo(colegio_id: string, periodo_id: string, nuevo: "activo" | "cerrado") {
  const filas = await db
    .update(periodos_academicos)
    .set({ estado: nuevo })
    .where(
      and(
        eq(periodos_academicos.id, periodo_id),
        eq(periodos_academicos.colegio_id, colegio_id),
        eq(periodos_academicos.estado, CAMBIOS_PERMITIDOS[nuevo]),
      ),
    )
    .returning({ id: periodos_academicos.id });
  return filas.length > 0;
}

// ===== El arbol: etapas > grados > secciones =====

export async function obtenerArbol(colegio_id: string, periodo_id: string) {
  const listaEtapas = await db
    .select()
    .from(etapas)
    .where(and(eq(etapas.periodo_id, periodo_id), eq(etapas.colegio_id, colegio_id)))
    .orderBy(asc(etapas.orden), asc(etapas.nombre));

  const idsEtapas = listaEtapas.map((etapa) => etapa.id);
  const listaGrados = idsEtapas.length
    ? await db
        .select()
        .from(grados)
        .where(and(inArray(grados.etapa_id, idsEtapas), eq(grados.colegio_id, colegio_id)))
        .orderBy(asc(grados.orden), asc(grados.nombre))
    : [];

  const idsGrados = listaGrados.map((grado) => grado.id);
  const listaSecciones = idsGrados.length
    ? await db
        .select()
        .from(secciones)
        .where(and(inArray(secciones.grado_id, idsGrados), eq(secciones.colegio_id, colegio_id)))
        .orderBy(asc(secciones.nombre))
    : [];

  // Armar las munecas rusas: cada etapa con sus grados, cada grado con sus secciones
  return listaEtapas.map((etapa) => ({
    ...etapa,
    grados: listaGrados
      .filter((grado) => grado.etapa_id === etapa.id)
      .map((grado) => ({
        ...grado,
        secciones: listaSecciones.filter((seccion) => seccion.grado_id === grado.id),
      })),
  }));
}

export type EtapaConGrados = Awaited<ReturnType<typeof obtenerArbol>>[number];

// El nuevo elemento va al final de su lista
async function siguienteOrden(tabla: typeof etapas | typeof grados, condicion: ReturnType<typeof eq>) {
  const [fila] = await db.select({ total: count() }).from(tabla).where(condicion);
  return fila?.total ?? 0;
}

export async function crearEtapa(colegio_id: string, datos: { periodo_id: string; nombre: string; modalidad: "ebr" | "eba" }) {
  const orden = await siguienteOrden(etapas, eq(etapas.periodo_id, datos.periodo_id));
  await db.insert(etapas).values({ colegio_id, orden, ...datos });
}

export async function crearGrado(colegio_id: string, datos: { etapa_id: string; nombre: string }) {
  const orden = await siguienteOrden(grados, eq(grados.etapa_id, datos.etapa_id));
  await db.insert(grados).values({ colegio_id, orden, ...datos });
}

export async function crearSeccion(colegio_id: string, datos: { grado_id: string; nombre: string; vacantes: number }) {
  await db.insert(secciones).values({ colegio_id, ...datos });
}

// ¿A que periodo pertenece este elemento? Sirve para no tocar periodos cerrados.
// Devuelve null si el elemento no existe o es de otro colegio.
export async function periodoDe(colegio_id: string, nivel: Nivel, id: string) {
  const columnas = { periodo_id: periodos_academicos.id, estado: periodos_academicos.estado };
  const delColegio = eq(periodos_academicos.colegio_id, colegio_id);

  if (nivel === "periodo") {
    const [fila] = await db.select(columnas).from(periodos_academicos).where(and(eq(periodos_academicos.id, id), delColegio));
    return fila ?? null;
  }
  if (nivel === "etapa") {
    const [fila] = await db
      .select(columnas)
      .from(etapas)
      .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
      .where(and(eq(etapas.id, id), delColegio));
    return fila ?? null;
  }
  if (nivel === "grado") {
    const [fila] = await db
      .select(columnas)
      .from(grados)
      .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
      .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
      .where(and(eq(grados.id, id), delColegio));
    return fila ?? null;
  }
  const [fila] = await db
    .select(columnas)
    .from(secciones)
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, etapas.periodo_id))
    .where(and(eq(secciones.id, id), delColegio));
  return fila ?? null;
}

export async function eliminarElemento(colegio_id: string, nivel: Exclude<Nivel, "periodo">, id: string) {
  const tabla = { etapa: etapas, grado: grados, seccion: secciones }[nivel];
  await db.delete(tabla).where(and(eq(tabla.id, id), eq(tabla.colegio_id, colegio_id)));
}


// ===== Editar y eliminar periodos =====

export class ErrorEstructura extends Error {}

// Cambia nombre y fechas. Lo ya registrado (bimestres y asistencia) debe seguir
// quedando dentro de las fechas nuevas.
export async function editarPeriodo(colegio_id: string, periodo_id: string, datos: DatosPeriodo) {
  await db.transaction(async (tx) => {
    const [periodo] = await tx
      .select({ estado: periodos_academicos.estado })
      .from(periodos_academicos)
      .where(and(eq(periodos_academicos.id, periodo_id), eq(periodos_academicos.colegio_id, colegio_id)))
      .for("update");
    if (!periodo) throw new ErrorEstructura("El periodo no existe.");
    if (periodo.estado === "cerrado") throw new ErrorEstructura("Un periodo cerrado no se puede editar.");

    const [[bimestres], [asistencia]] = await Promise.all([
      tx
        .select({ desde: min(periodos_evaluacion.fecha_inicio), hasta: max(periodos_evaluacion.fecha_fin) })
        .from(periodos_evaluacion)
        .innerJoin(etapas, eq(etapas.id, periodos_evaluacion.etapa_id))
        .where(and(eq(etapas.periodo_id, periodo_id), eq(periodos_evaluacion.colegio_id, colegio_id))),
      tx
        .select({ desde: min(asistencias.fecha), hasta: max(asistencias.fecha) })
        .from(asistencias)
        .innerJoin(matriculas, eq(matriculas.id, asistencias.matricula_id))
        .where(and(eq(matriculas.periodo_id, periodo_id), eq(asistencias.colegio_id, colegio_id))),
    ]);

    const fechas = [bimestres, asistencia].filter((rango) => rango?.desde);
    const primera = fechas.map((rango) => rango!.desde!).sort()[0];
    const ultima = fechas.map((rango) => rango!.hasta!).sort().at(-1);
    if (primera && datos.fecha_inicio > primera) {
      throw new ErrorEstructura(
        `Ya hay bimestres o asistencia desde el ${formatearFecha(primera)}: la fecha de inicio no puede ser posterior.`,
      );
    }
    if (ultima && datos.fecha_fin < ultima) {
      throw new ErrorEstructura(
        `Ya hay bimestres o asistencia hasta el ${formatearFecha(ultima)}: la fecha de fin no puede ser anterior.`,
      );
    }

    await tx
      .update(periodos_academicos)
      .set(datos)
      .where(and(eq(periodos_academicos.id, periodo_id), eq(periodos_academicos.colegio_id, colegio_id)));
  });
}

// Solo se elimina un periodo vacio: sin etapas, matriculas ni conceptos de pago
export async function eliminarPeriodo(colegio_id: string, periodo_id: string) {
  await db.transaction(async (tx) => {
    const [periodo] = await tx
      .select({ nombre: periodos_academicos.nombre })
      .from(periodos_academicos)
      .where(and(eq(periodos_academicos.id, periodo_id), eq(periodos_academicos.colegio_id, colegio_id)))
      .for("update");
    if (!periodo) throw new ErrorEstructura("El periodo no existe.");

    const contar = async (tabla: typeof etapas | typeof matriculas | typeof conceptos_pago) => {
      const [fila] = await tx
        .select({ total: count() })
        .from(tabla)
        .where(and(eq(tabla.periodo_id, periodo_id), eq(tabla.colegio_id, colegio_id)));
      return fila?.total ?? 0;
    };
    const [totalEtapas, totalMatriculas, totalConceptos] = [
      await contar(etapas),
      await contar(matriculas),
      await contar(conceptos_pago),
    ];

    const pendientes = [
      totalMatriculas && `${totalMatriculas} ${totalMatriculas === 1 ? "matrícula" : "matrículas"}`,
      totalConceptos && `${totalConceptos} ${totalConceptos === 1 ? "concepto de pago" : "conceptos de pago"}`,
      totalEtapas && `${totalEtapas} ${totalEtapas === 1 ? "etapa" : "etapas"}`,
    ].filter(Boolean);
    if (pendientes.length > 0) {
      throw new ErrorEstructura(
        `No se puede eliminar ${periodo.nombre}: tiene ${pendientes.join(", ")}. ` +
          (totalMatriculas ? "Un periodo con matrículas se conserva como historial." : "Elimínalos primero."),
      );
    }

    await tx
      .delete(periodos_academicos)
      .where(and(eq(periodos_academicos.id, periodo_id), eq(periodos_academicos.colegio_id, colegio_id)));
  });
}