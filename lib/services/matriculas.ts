
import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  alumno_apoderados,
  alumnos,
  apoderados,
  etapas,
  grados,
  matriculas,
  periodos_academicos,
  secciones,
} from "@/lib/db/schema";
import type { DatosAlumnoNuevo, DatosApoderado, TipoDocumento } from "@/lib/validaciones/matriculas";
import { generarCuotas } from "./pagos";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).

const VIGENTES = ["pendiente", "activa"] as const;

// Un error "esperado" que se le puede mostrar tal cual al usuario
export class ErrorMatricula extends Error {}

export async function obtenerPeriodoActivo(colegio_id: string) {
  const [periodo] = await db
    .select({ id: periodos_academicos.id, nombre: periodos_academicos.nombre })
    .from(periodos_academicos)
    .where(and(eq(periodos_academicos.colegio_id, colegio_id), eq(periodos_academicos.estado, "activo")))
    .limit(1);
  return periodo ?? null;
}

// Cada seccion del periodo con sus vacantes ocupadas
export async function listarSeccionesConVacantes(colegio_id: string, periodo_id: string) {
  const ocupadas = db
    .select({ seccion_id: matriculas.seccion_id, total: count().as("total") })
    .from(matriculas)
    .where(and(eq(matriculas.colegio_id, colegio_id), inArray(matriculas.estado, [...VIGENTES])))
    .groupBy(matriculas.seccion_id)
    .as("ocupadas");

  return db
    .select({
      id: secciones.id,
      seccion: secciones.nombre,
      vacantes: secciones.vacantes,
      ocupadas: sql<number>`coalesce(${ocupadas.total}, 0)`.mapWith(Number),
      grado: grados.nombre,
      etapa: etapas.nombre,
    })
    .from(secciones)
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .leftJoin(ocupadas, eq(ocupadas.seccion_id, secciones.id))
    .where(and(eq(secciones.colegio_id, colegio_id), eq(etapas.periodo_id, periodo_id)))
    .orderBy(asc(etapas.orden), asc(etapas.nombre), asc(grados.orden), asc(grados.nombre), asc(secciones.nombre));
}

export type SeccionConVacantes = Awaited<ReturnType<typeof listarSeccionesConVacantes>>[number];

// Busca al alumno por su documento y, si existe, su matricula vigente en el periodo
export async function buscarAlumnoPorDocumento(
  colegio_id: string,
  periodo_id: string,
  tipo_documento: TipoDocumento,
  numero_documento: string,
) {
  const [alumno] = await db
    .select({
      id: alumnos.id,
      nombres: alumnos.nombres,
      apellido_paterno: alumnos.apellido_paterno,
      apellido_materno: alumnos.apellido_materno,
    })
    .from(alumnos)
    .where(
      and(
        eq(alumnos.colegio_id, colegio_id),
        eq(alumnos.tipo_documento, tipo_documento),
        eq(alumnos.numero_documento, numero_documento),
      ),
    )
    .limit(1);
  if (!alumno) return null;

  const [vigente] = await db
    .select({ grado: grados.nombre, seccion: secciones.nombre })
    .from(matriculas)
    .innerJoin(secciones, eq(secciones.id, matriculas.seccion_id))
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .where(
      and(
        eq(matriculas.colegio_id, colegio_id),
        eq(matriculas.alumno_id, alumno.id),
        eq(matriculas.periodo_id, periodo_id),
        inArray(matriculas.estado, [...VIGENTES]),
      ),
    )
    .limit(1);

  return { ...alumno, matriculaVigente: vigente ?? null };
}

export async function listarMatriculas(colegio_id: string, periodo_id: string, busqueda = "") {
  const texto = `%${busqueda.trim()}%`;

  return db
    .select({
      id: matriculas.id,
      estado: matriculas.estado,
      fecha: matriculas.fecha_matricula,
      documento: alumnos.numero_documento,
      nombres: alumnos.nombres,
      apellido_paterno: alumnos.apellido_paterno,
      apellido_materno: alumnos.apellido_materno,
      grado: grados.nombre,
      seccion: secciones.nombre,
      etapa: etapas.nombre,
    })
    .from(matriculas)
    .innerJoin(alumnos, eq(alumnos.id, matriculas.alumno_id))
    .innerJoin(secciones, eq(secciones.id, matriculas.seccion_id))
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .where(
      and(
        eq(matriculas.colegio_id, colegio_id),
        eq(matriculas.periodo_id, periodo_id),
        busqueda.trim()
          ? or(
              ilike(alumnos.nombres, texto),
              ilike(alumnos.apellido_paterno, texto),
              ilike(alumnos.apellido_materno, texto),
              ilike(alumnos.numero_documento, texto),
            )
          : undefined,
      ),
    )
    .orderBy(
      asc(etapas.orden),
      asc(grados.orden),
      asc(secciones.nombre),
      asc(alumnos.apellido_paterno),
      asc(alumnos.apellido_materno),
      asc(alumnos.nombres),
    )
    .limit(500);
}

type DatosMatricular = {
  tipo_documento: TipoDocumento;
  numero_documento: string;
  seccion_id: string;
  alumnoNuevo: DatosAlumnoNuevo | null;
  apoderado: DatosApoderado | null;
};

// Todo o nada: si falla un paso, no queda nada guardado a medias
export async function matricular(colegio_id: string, usuario_id: string, datos: DatosMatricular) {
  return db.transaction(async (tx) => {
    // 1. Debe haber un periodo activo
    const [periodo] = await tx
      .select({ id: periodos_academicos.id })
      .from(periodos_academicos)
      .where(and(eq(periodos_academicos.colegio_id, colegio_id), eq(periodos_academicos.estado, "activo")));
    if (!periodo) throw new ErrorMatricula("No hay un periodo activo. Actívalo en Estructura.");

    // 2. La seccion debe ser de este periodo. "for update" la bloquea hasta terminar:
    //    si otra secretaria matricula en la misma seccion, espera su turno.
    const [seccion] = await tx
      .select({ id: secciones.id, nombre: secciones.nombre, vacantes: secciones.vacantes, grado: grados.nombre })
      .from(secciones)
      .innerJoin(grados, eq(grados.id, secciones.grado_id))
      .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
      .where(and(eq(secciones.id, datos.seccion_id), eq(secciones.colegio_id, colegio_id), eq(etapas.periodo_id, periodo.id)))
      .for("update", { of: secciones });
    if (!seccion) throw new ErrorMatricula("Esa sección no pertenece al periodo activo.");

    // 3. ¿Quedan vacantes? (se cuenta despues de bloquear, asi el numero es real)
    const [ocupadas] = await tx
      .select({ total: count() })
      .from(matriculas)
      .where(and(eq(matriculas.seccion_id, seccion.id), inArray(matriculas.estado, [...VIGENTES])));
    if ((ocupadas?.total ?? 0) >= seccion.vacantes) {
      throw new ErrorMatricula(`${seccion.grado} ${seccion.nombre} ya no tiene vacantes.`);
    }

    // 4. El alumno: se usa el que ya existe o se crea
    const [existente] = await tx
      .select({ id: alumnos.id })
      .from(alumnos)
      .where(
        and(
          eq(alumnos.colegio_id, colegio_id),
          eq(alumnos.tipo_documento, datos.tipo_documento),
          eq(alumnos.numero_documento, datos.numero_documento),
        ),
      );

    let alumno_id = existente?.id;
    if (alumno_id) {
      // Registrar la autorizacion si aun no la tenia
      await tx
        .update(alumnos)
        .set({ consentimiento_datos_en: new Date() })
        .where(and(eq(alumnos.id, alumno_id), isNull(alumnos.consentimiento_datos_en)));
    } else {
      if (!datos.alumnoNuevo) throw new ErrorMatricula("Faltan los datos del alumno. Vuelve a buscarlo por su documento.");
      const [nuevo] = await tx
        .insert(alumnos)
        .values({
          colegio_id,
          tipo_documento: datos.tipo_documento,
          numero_documento: datos.numero_documento,
          nombres: datos.alumnoNuevo.nombres,
          apellido_paterno: datos.alumnoNuevo.apellido_paterno,
          apellido_materno: datos.alumnoNuevo.apellido_materno || null,
          fecha_nacimiento: datos.alumnoNuevo.fecha_nacimiento,
          sexo: datos.alumnoNuevo.sexo,
          telefono: datos.alumnoNuevo.telefono || null,
          direccion: datos.alumnoNuevo.direccion || null,
          consentimiento_datos_en: new Date(),
        })
        .returning({ id: alumnos.id });
      alumno_id = nuevo.id;
    }

    // 5. El apoderado (opcional): se usa el que ya existe o se crea, y se enlaza
    if (datos.apoderado) {
      const a = datos.apoderado;
      const [apoderadoExistente] = await tx
        .select({ id: apoderados.id })
        .from(apoderados)
        .where(
          and(
            eq(apoderados.colegio_id, colegio_id),
            eq(apoderados.tipo_documento, a.apoderado_tipo_documento),
            eq(apoderados.numero_documento, a.apoderado_numero_documento),
          ),
        );

      let apoderado_id = apoderadoExistente?.id;
      if (!apoderado_id) {
        const [nuevo] = await tx
          .insert(apoderados)
          .values({
            colegio_id,
            tipo_documento: a.apoderado_tipo_documento,
            numero_documento: a.apoderado_numero_documento,
            nombres: a.apoderado_nombres,
            apellidos: a.apoderado_apellidos,
            telefono: a.apoderado_telefono || null,
            correo: a.apoderado_correo || null,
          })
          .returning({ id: apoderados.id });
        apoderado_id = nuevo.id;
      }

      // Sera el principal si el alumno todavia no tiene uno
      const [principal] = await tx
        .select({ total: count() })
        .from(alumno_apoderados)
        .where(and(eq(alumno_apoderados.alumno_id, alumno_id), eq(alumno_apoderados.es_principal, true)));

      await tx
        .insert(alumno_apoderados)
        .values({
          alumno_id,
          apoderado_id,
          colegio_id,
          parentesco: a.parentesco,
          es_principal: (principal?.total ?? 0) === 0,
        })
        .onConflictDoNothing();
    }

    // 6. La matricula
    const [matricula] = await tx
      .insert(matriculas)
      .values({
        colegio_id,
        alumno_id,
        periodo_id: periodo.id,
        seccion_id: seccion.id,
        estado: "activa",
        registrado_por: usuario_id,
      })
      .returning({ id: matriculas.id });

    // 7. Sus cuotas, si el colegio ya configuro los conceptos de pago
    await generarCuotas(tx, colegio_id, periodo.id, matricula.id);

    return { id: matricula.id, grado: seccion.grado, seccion: seccion.nombre };
  });
}

// ===== Ficha, cambio de seccion y retiro =====

export async function obtenerFicha(colegio_id: string, matricula_id: string) {
  const [ficha] = await db
    .select({
      id: matriculas.id,
      estado: matriculas.estado,
      fecha_matricula: matriculas.fecha_matricula,
      fecha_retiro: matriculas.fecha_retiro,
      motivo_retiro: matriculas.motivo_retiro,
      seccion_id: matriculas.seccion_id,
      periodo_id: periodos_academicos.id,
      periodo: periodos_academicos.nombre,
      estado_periodo: periodos_academicos.estado,
      seccion: secciones.nombre,
      grado: grados.nombre,
      etapa: etapas.nombre,
      alumno: {
        id: alumnos.id,
        tipo_documento: alumnos.tipo_documento,
        numero_documento: alumnos.numero_documento,
        nombres: alumnos.nombres,
        apellido_paterno: alumnos.apellido_paterno,
        apellido_materno: alumnos.apellido_materno,
        fecha_nacimiento: alumnos.fecha_nacimiento,
        sexo: alumnos.sexo,
        telefono: alumnos.telefono,
        direccion: alumnos.direccion,
        codigo_estudiante: alumnos.codigo_estudiante,
        consentimiento_datos_en: alumnos.consentimiento_datos_en,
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
  if (!ficha) return null;

  const [listaApoderados, historial] = await Promise.all([
    db
      .select({
        id: apoderados.id,
        nombres: apoderados.nombres,
        apellidos: apoderados.apellidos,
        numero_documento: apoderados.numero_documento,
        telefono: apoderados.telefono,
        correo: apoderados.correo,
        parentesco: alumno_apoderados.parentesco,
        es_principal: alumno_apoderados.es_principal,
      })
      .from(alumno_apoderados)
      .innerJoin(apoderados, eq(apoderados.id, alumno_apoderados.apoderado_id))
      .where(and(eq(alumno_apoderados.alumno_id, ficha.alumno.id), eq(alumno_apoderados.colegio_id, colegio_id)))
      .orderBy(desc(alumno_apoderados.es_principal), asc(apoderados.apellidos)),
    db
      .select({
        id: matriculas.id,
        estado: matriculas.estado,
        periodo: periodos_academicos.nombre,
        grado: grados.nombre,
        seccion: secciones.nombre,
      })
      .from(matriculas)
      .innerJoin(periodos_academicos, eq(periodos_academicos.id, matriculas.periodo_id))
      .innerJoin(secciones, eq(secciones.id, matriculas.seccion_id))
      .innerJoin(grados, eq(grados.id, secciones.grado_id))
      .where(
        and(
          eq(matriculas.alumno_id, ficha.alumno.id),
          eq(matriculas.colegio_id, colegio_id),
          ne(matriculas.id, ficha.id),
        ),
      )
      .orderBy(desc(periodos_academicos.fecha_inicio), desc(matriculas.creado_en)),
  ]);

  return { ...ficha, apoderados: listaApoderados, historial };
}

export type Ficha = NonNullable<Awaited<ReturnType<typeof obtenerFicha>>>;

type Transaccion = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Trae la matricula bloqueada, solo si sigue vigente y su periodo esta activo
async function matriculaModificable(tx: Transaccion, colegio_id: string, matricula_id: string) {
  const [matricula] = await tx
    .select({
      id: matriculas.id,
      seccion_id: matriculas.seccion_id,
      periodo_id: matriculas.periodo_id,
      fecha_matricula: matriculas.fecha_matricula,
    })
    .from(matriculas)
    .innerJoin(periodos_academicos, eq(periodos_academicos.id, matriculas.periodo_id))
    .where(
      and(
        eq(matriculas.id, matricula_id),
        eq(matriculas.colegio_id, colegio_id),
        inArray(matriculas.estado, [...VIGENTES]),
        eq(periodos_academicos.estado, "activo"),
      ),
    )
    .for("update", { of: matriculas });
  if (!matricula) throw new ErrorMatricula("Esta matrícula ya no se puede modificar. Recarga la página.");
  return matricula;
}

export async function cambiarSeccion(colegio_id: string, matricula_id: string, nueva_seccion_id: string) {
  return db.transaction(async (tx) => {
    const matricula = await matriculaModificable(tx, colegio_id, matricula_id);
    if (matricula.seccion_id === nueva_seccion_id) throw new ErrorMatricula("El alumno ya está en esa sección.");

    // La nueva seccion debe ser del mismo periodo; se bloquea para contar bien
    const [seccion] = await tx
      .select({ id: secciones.id, nombre: secciones.nombre, vacantes: secciones.vacantes, grado: grados.nombre })
      .from(secciones)
      .innerJoin(grados, eq(grados.id, secciones.grado_id))
      .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
      .where(
        and(
          eq(secciones.id, nueva_seccion_id),
          eq(secciones.colegio_id, colegio_id),
          eq(etapas.periodo_id, matricula.periodo_id),
        ),
      )
      .for("update", { of: secciones });
    if (!seccion) throw new ErrorMatricula("Esa sección no pertenece a este periodo.");

    const [ocupadas] = await tx
      .select({ total: count() })
      .from(matriculas)
      .where(and(eq(matriculas.seccion_id, seccion.id), inArray(matriculas.estado, [...VIGENTES])));
    if ((ocupadas?.total ?? 0) >= seccion.vacantes) {
      throw new ErrorMatricula(`${seccion.grado} ${seccion.nombre} ya no tiene vacantes.`);
    }

    await tx.update(matriculas).set({ seccion_id: seccion.id }).where(eq(matriculas.id, matricula.id));
    return { grado: seccion.grado, seccion: seccion.nombre };
  });
}

export async function retirarMatricula(
  colegio_id: string,
  matricula_id: string,
  datos: { tipo: "retirada" | "trasladada"; fecha_retiro: string; motivo_retiro: string },
) {
  return db.transaction(async (tx) => {
    const matricula = await matriculaModificable(tx, colegio_id, matricula_id);
    if (datos.fecha_retiro < matricula.fecha_matricula) {
      throw new ErrorMatricula("La fecha de retiro no puede ser anterior a la fecha de matrícula.");
    }

    await tx
      .update(matriculas)
      .set({ estado: datos.tipo, fecha_retiro: datos.fecha_retiro, motivo_retiro: datos.motivo_retiro })
      .where(eq(matriculas.id, matricula.id));
  });
}

export async function contarMatriculados(colegio_id: string, periodo_id: string) {
  const [fila] = await db
    .select({ total: count() })
    .from(matriculas)
    .where(
      and(
        eq(matriculas.colegio_id, colegio_id),
        eq(matriculas.periodo_id, periodo_id),
        inArray(matriculas.estado, [...VIGENTES]),
      ),
    );
  return fila?.total ?? 0;
}