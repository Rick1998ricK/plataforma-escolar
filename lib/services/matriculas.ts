import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  alumno_apoderados,
  alumnos,
  apoderados,
  asistencias,
  cuotas,
  etapas,
  grados,
  matriculas,
  notas,
  pagos,
  periodos_academicos,
  secciones,
} from "@/lib/db/schema";
import { hoyLima } from "@/lib/utils";
import type {
  DatosAlumnoNuevo,
  DatosApoderado,
  DatosEditarAlumno,
  DatosEditarApoderado,
  TipoDocumento,
} from "@/lib/validaciones/matriculas";
import { generarCuotas } from "./pagos";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).

const VIGENTES = ["pendiente", "activa"] as const;

// Un error "esperado" que se le puede mostrar tal cual al usuario
export class ErrorMatricula extends Error {}

// Edad cumplida en una fecha: edadEn("2012-05-10", "2026-05-09") -> 13
function edadEn(nacimiento: string, fecha: string) {
  const [anio1, mes1, dia1] = nacimiento.split("-").map(Number);
  const [anio2, mes2, dia2] = fecha.split("-").map(Number);
  return anio2 - anio1 - (mes2 < mes1 || (mes2 === mes1 && dia2 < dia1) ? 1 : 0);
}

// EBA: desde los 14 años. Menor de 18: con apoderado.
const EDAD_MINIMA_EBA = 14;
const MAYORIA_DE_EDAD = 18;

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
      etapa_id: etapas.id,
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
      .select({
        id: secciones.id,
        nombre: secciones.nombre,
        vacantes: secciones.vacantes,
        grado: grados.nombre,
        modalidad: etapas.modalidad,
      })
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
      .select({ id: alumnos.id, fecha_nacimiento: alumnos.fecha_nacimiento })
      .from(alumnos)
      .where(
        and(
          eq(alumnos.colegio_id, colegio_id),
          eq(alumnos.tipo_documento, datos.tipo_documento),
          eq(alumnos.numero_documento, datos.numero_documento),
        ),
      );

    // 4b. La edad, a la fecha de hoy
    const nacimiento = existente?.fecha_nacimiento ?? datos.alumnoNuevo?.fecha_nacimiento;
    if (nacimiento) {
      const edad = edadEn(nacimiento, hoyLima());
      if (seccion.modalidad === "eba" && edad < EDAD_MINIMA_EBA) {
        throw new ErrorMatricula(`En EBA la matrícula es desde los ${EDAD_MINIMA_EBA} años (el alumno tiene ${edad}).`);
      }
      if (edad < MAYORIA_DE_EDAD && !datos.apoderado) {
        // Un alumno ya registrado puede tener su apoderado de antes
        const [conApoderado] = existente
          ? await tx.select({ total: count() }).from(alumno_apoderados).where(eq(alumno_apoderados.alumno_id, existente.id))
          : [{ total: 0 }];
        if ((conApoderado?.total ?? 0) === 0) {
          throw new ErrorMatricula(`El alumno tiene ${edad} años: es menor de edad y necesita un apoderado.`);
        }
      }
    }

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

    return { id: matricula.id, alumno_id, grado: seccion.grado, seccion: seccion.nombre };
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
      etapa_id: etapas.id,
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
        foto_en: alumnos.foto_en,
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
        tipo_documento: apoderados.tipo_documento,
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

  // Los otros alumnos de cada apoderado (hermanos), con su matricula de este periodo si tienen
  const idsApoderados = listaApoderados.map((apoderado) => apoderado.id);
  const otros = idsApoderados.length
    ? await db
        .select({
          apoderado_id: alumno_apoderados.apoderado_id,
          alumno_id: alumnos.id,
          nombres: alumnos.nombres,
          apellido_paterno: alumnos.apellido_paterno,
          matricula_id: matriculas.id,
          estado: matriculas.estado,
          grado: grados.nombre,
          seccion: secciones.nombre,
        })
        .from(alumno_apoderados)
        .innerJoin(alumnos, eq(alumnos.id, alumno_apoderados.alumno_id))
        .leftJoin(matriculas, and(eq(matriculas.alumno_id, alumnos.id), eq(matriculas.periodo_id, ficha.periodo_id)))
        .leftJoin(secciones, eq(secciones.id, matriculas.seccion_id))
        .leftJoin(grados, eq(grados.id, secciones.grado_id))
        .where(
          and(
            inArray(alumno_apoderados.apoderado_id, idsApoderados),
            eq(alumno_apoderados.colegio_id, colegio_id),
            ne(alumnos.id, ficha.alumno.id),
          ),
        )
        .orderBy(asc(alumnos.apellido_paterno), asc(alumnos.nombres))
    : [];

  // Si un hermano tiene dos matriculas en el periodo (una retirada), se muestra la vigente
  const vigente = (estado: string | null) => estado === "activa" || estado === "pendiente";
  const apoderadosConOtros = listaApoderados.map((apoderado) => {
    const porAlumno = new Map<string, (typeof otros)[number]>();
    for (const fila of otros.filter((otro) => otro.apoderado_id === apoderado.id)) {
      const previo = porAlumno.get(fila.alumno_id);
      if (!previo || (!vigente(previo.estado) && vigente(fila.estado))) porAlumno.set(fila.alumno_id, fila);
    }
    return { ...apoderado, otros: [...porAlumno.values()] };
  });

  return { ...ficha, apoderados: apoderadosConOtros, historial };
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

    // La etapa actual (Primaria, Secundaria...): solo se cambia dentro de ella,
    // porque cada etapa tiene sus propias cuotas, areas y bimestres
    const [actual] = await tx
      .select({ etapa_id: grados.etapa_id, etapa: etapas.nombre })
      .from(secciones)
      .innerJoin(grados, eq(grados.id, secciones.grado_id))
      .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
      .where(eq(secciones.id, matricula.seccion_id));

    // La nueva seccion debe ser del mismo periodo; se bloquea para contar bien
    const [seccion] = await tx
      .select({
        id: secciones.id,
        nombre: secciones.nombre,
        vacantes: secciones.vacantes,
        grado: grados.nombre,
        etapa_id: grados.etapa_id,
      })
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
    if (seccion.etapa_id !== actual?.etapa_id) {
      throw new ErrorMatricula(
        `Solo se puede cambiar a otra sección de ${actual?.etapa ?? "la misma etapa"}. Para pasar a otra etapa, retira la matrícula y matricula de nuevo.`,
      );
    }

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

// ===== Editar datos =====

// El alumno de una matricula (de este colegio), o error
async function alumnoDeMatricula(tx: Transaccion, colegio_id: string, matricula_id: string) {
  const [fila] = await tx
    .select({ alumno_id: matriculas.alumno_id })
    .from(matriculas)
    .where(and(eq(matriculas.id, matricula_id), eq(matriculas.colegio_id, colegio_id)));
  if (!fila) throw new ErrorMatricula("No encontramos esa matrícula. Recarga la página.");
  return fila.alumno_id;
}

export async function editarAlumno(colegio_id: string, datos: DatosEditarAlumno) {
  await db.transaction(async (tx) => {
    const alumno_id = await alumnoDeMatricula(tx, colegio_id, datos.matricula_id);
    await tx
      .update(alumnos)
      .set({
        tipo_documento: datos.tipo_documento,
        numero_documento: datos.numero_documento,
        nombres: datos.nombres,
        apellido_paterno: datos.apellido_paterno,
        apellido_materno: datos.apellido_materno || null,
        fecha_nacimiento: datos.fecha_nacimiento,
        sexo: datos.sexo,
        telefono: datos.telefono || null,
        direccion: datos.direccion || null,
        codigo_estudiante: datos.codigo_estudiante || null,
      })
      .where(and(eq(alumnos.id, alumno_id), eq(alumnos.colegio_id, colegio_id)));
  });
}

// Los datos del apoderado son de la PERSONA: si es apoderado de hermanos, el cambio se ve en todos.
// El parentesco es de la relacion con ESTE alumno.
export async function editarApoderado(colegio_id: string, datos: DatosEditarApoderado) {
  await db.transaction(async (tx) => {
    const alumno_id = await alumnoDeMatricula(tx, colegio_id, datos.matricula_id);
    const [enlace] = await tx
      .select({ apoderado_id: alumno_apoderados.apoderado_id })
      .from(alumno_apoderados)
      .where(
        and(
          eq(alumno_apoderados.alumno_id, alumno_id),
          eq(alumno_apoderados.apoderado_id, datos.apoderado_id),
          eq(alumno_apoderados.colegio_id, colegio_id),
        ),
      );
    if (!enlace) throw new ErrorMatricula("Ese apoderado no pertenece a este alumno. Recarga la página.");

    await tx
      .update(apoderados)
      .set({
        tipo_documento: datos.apoderado_tipo_documento,
        numero_documento: datos.apoderado_numero_documento,
        nombres: datos.apoderado_nombres,
        apellidos: datos.apoderado_apellidos,
        telefono: datos.apoderado_telefono || null,
        correo: datos.apoderado_correo || null,
      })
      .where(and(eq(apoderados.id, datos.apoderado_id), eq(apoderados.colegio_id, colegio_id)));
    await tx
      .update(alumno_apoderados)
      .set({ parentesco: datos.parentesco })
      .where(and(eq(alumno_apoderados.alumno_id, alumno_id), eq(alumno_apoderados.apoderado_id, datos.apoderado_id)));
  });
}

// ===== Reincorporar y eliminar =====

// Un retirado del periodo activo vuelve a clases: misma matricula (conserva su historial),
// en una seccion de su misma etapa con vacante
export async function reincorporar(colegio_id: string, matricula_id: string, seccion_id: string) {
  return db.transaction(async (tx) => {
    const [matricula] = await tx
      .select({ id: matriculas.id, periodo_id: matriculas.periodo_id, etapa_id: grados.etapa_id })
      .from(matriculas)
      .innerJoin(periodos_academicos, eq(periodos_academicos.id, matriculas.periodo_id))
      .innerJoin(secciones, eq(secciones.id, matriculas.seccion_id))
      .innerJoin(grados, eq(grados.id, secciones.grado_id))
      .where(
        and(
          eq(matriculas.id, matricula_id),
          eq(matriculas.colegio_id, colegio_id),
          inArray(matriculas.estado, ["retirada", "trasladada"]),
          eq(periodos_academicos.estado, "activo"),
        ),
      )
      .for("update", { of: matriculas });
    if (!matricula) throw new ErrorMatricula("Esta matrícula no se puede reincorporar. Recarga la página.");

    const [seccion] = await tx
      .select({ id: secciones.id, nombre: secciones.nombre, vacantes: secciones.vacantes, grado: grados.nombre })
      .from(secciones)
      .innerJoin(grados, eq(grados.id, secciones.grado_id))
      .where(
        and(eq(secciones.id, seccion_id), eq(secciones.colegio_id, colegio_id), eq(grados.etapa_id, matricula.etapa_id)),
      )
      .for("update", { of: secciones });
    if (!seccion) throw new ErrorMatricula("Elige una sección de su misma etapa.");

    const [ocupadas] = await tx
      .select({ total: count() })
      .from(matriculas)
      .where(and(eq(matriculas.seccion_id, seccion.id), inArray(matriculas.estado, [...VIGENTES])));
    if ((ocupadas?.total ?? 0) >= seccion.vacantes) {
      throw new ErrorMatricula(`${seccion.grado} ${seccion.nombre} ya no tiene vacantes.`);
    }

    await tx
      .update(matriculas)
      .set({ estado: "activa", fecha_retiro: null, motivo_retiro: null, seccion_id: seccion.id })
      .where(eq(matriculas.id, matricula.id));

    // Si mientras estuvo retirado se crearon conceptos nuevos, recibe sus cuotas
    await generarCuotas(tx, colegio_id, matricula.periodo_id, matricula.id);
    return { grado: seccion.grado, seccion: seccion.nombre };
  });
}

// Solo para una matricula hecha por error: sin pagos, notas ni asistencia.
// Si el alumno no tiene otras matriculas, se borran tambien sus datos (y los de
// apoderados que no tengan otros alumnos): no guardamos datos personales sin motivo.
export async function eliminarMatricula(colegio_id: string, matricula_id: string) {
  return db.transaction(async (tx) => {
    const [matricula] = await tx
      .select({ id: matriculas.id, alumno_id: matriculas.alumno_id, estado_periodo: periodos_academicos.estado })
      .from(matriculas)
      .innerJoin(periodos_academicos, eq(periodos_academicos.id, matriculas.periodo_id))
      .where(and(eq(matriculas.id, matricula_id), eq(matriculas.colegio_id, colegio_id)))
      .for("update", { of: matriculas });
    if (!matricula) throw new ErrorMatricula("No encontramos esa matrícula. Recarga la página.");
    if (matricula.estado_periodo === "cerrado") throw new ErrorMatricula("El periodo está cerrado: su historial no se borra.");

    // ¿Ya tiene historial? (los pagos anulados tambien cuentan: son recibos emitidos)
    const [[conPagos], [conNotas], [conAsistencia]] = await Promise.all([
      tx
        .select({ total: count() })
        .from(pagos)
        .innerJoin(cuotas, eq(cuotas.id, pagos.cuota_id))
        .where(eq(cuotas.matricula_id, matricula.id)),
      tx.select({ total: count() }).from(notas).where(eq(notas.matricula_id, matricula.id)),
      tx.select({ total: count() }).from(asistencias).where(eq(asistencias.matricula_id, matricula.id)),
    ]);
    const historial = [
      (conPagos?.total ?? 0) > 0 && "pagos",
      (conNotas?.total ?? 0) > 0 && "notas",
      (conAsistencia?.total ?? 0) > 0 && "asistencia",
    ].filter(Boolean);
    if (historial.length > 0) {
      throw new ErrorMatricula(
        `No se puede eliminar: ya tiene ${historial.join(", ")}. Si el alumno dejó el colegio, registra su retiro.`,
      );
    }

    await tx.delete(cuotas).where(eq(cuotas.matricula_id, matricula.id));
    await tx.delete(matriculas).where(eq(matriculas.id, matricula.id));

    // ¿Le quedan otras matriculas (de otros años)? Si no, se borran sus datos
    const [otras] = await tx.select({ total: count() }).from(matriculas).where(eq(matriculas.alumno_id, matricula.alumno_id));
    if ((otras?.total ?? 0) > 0) return { alumnoBorrado: false, alumno_id: matricula.alumno_id };

    const susApoderados = await tx
      .select({ id: alumno_apoderados.apoderado_id })
      .from(alumno_apoderados)
      .where(eq(alumno_apoderados.alumno_id, matricula.alumno_id));
    await tx.delete(alumnos).where(and(eq(alumnos.id, matricula.alumno_id), eq(alumnos.colegio_id, colegio_id)));

    // Apoderados que se quedaron sin ningun alumno
    const ids = susApoderados.map((fila) => fila.id);
    if (ids.length > 0) {
      await tx.delete(apoderados).where(
        and(
          inArray(apoderados.id, ids),
          eq(apoderados.colegio_id, colegio_id),
          sql`not exists (select 1 from ${alumno_apoderados} where ${alumno_apoderados.apoderado_id} = ${apoderados.id})`,
        ),
      );
    }
    return { alumnoBorrado: true, alumno_id: matricula.alumno_id };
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