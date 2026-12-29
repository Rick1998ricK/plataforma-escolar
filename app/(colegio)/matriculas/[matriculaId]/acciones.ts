"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import { errorPostgres } from "@/lib/db/errores";
import { borrarArchivoFoto, ErrorFoto, guardarFotoAlumno, leerFoto, quitarFotoAlumno } from "@/lib/services/fotos";
import {
  cambiarSeccion,
  editarAlumno,
  editarApoderado,
  eliminarMatricula,
  ErrorMatricula,
  reincorporar,
  retirarMatricula,
} from "@/lib/services/matriculas";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import {
  esquemaCambioSeccion,
  esquemaEditarAlumno,
  esquemaEditarApoderado,
  esquemaReincorporar,
  esquemaRetiro,
} from "@/lib/validaciones/matriculas";

const SIN_PERMISO = "No tienes permiso para modificar matrículas.";

function leer(datos: FormData, campos: string[]) {
  return Object.fromEntries(campos.map((campo) => [campo, String(datos.get(campo) ?? "")]));
}

// Todo lo que llego en el formulario (para devolverlo si algo falla)
function todo(datos: FormData) {
  return Object.fromEntries(
    [...datos.entries()].filter(([clave, valor]) => typeof valor === "string" && !clave.startsWith("$")),
  ) as Record<string, string>;
}

export async function accionCambiarSeccion(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = leer(datos, ["matricula_id", "seccion_id"]);

  const sesion = await sesionConPermiso("matriculas.gestionar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores };

  const resultado = esquemaCambioSeccion.safeParse(valores);
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores };

  try {
    const nueva = await cambiarSeccion(sesion.colegio_id, resultado.data.matricula_id, resultado.data.seccion_id);
    revalidatePath("/matriculas", "layout");
    return { ok: true, mensaje: `Cambiado a ${nueva.grado} ${nueva.seccion}`, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorMatricula) return { ok: false, mensaje: error.message, errores: {}, valores };
    throw error;
  }
}

export async function accionRetirar(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = leer(datos, ["matricula_id", "tipo", "fecha_retiro", "motivo_retiro"]);

  const sesion = await sesionConPermiso("matriculas.gestionar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores };

  const resultado = esquemaRetiro.safeParse(valores);
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores };

  try {
    await retirarMatricula(sesion.colegio_id, resultado.data.matricula_id, resultado.data);
    revalidatePath("/matriculas", "layout");
    return { ok: true, mensaje: null, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorMatricula) return { ok: false, mensaje: error.message, errores: {}, valores };
    throw error;
  }
}

// ===== Editar datos =====

export async function accionEditarAlumno(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = todo(datos);
  const sesion = await sesionConPermiso("matriculas.gestionar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores };

  const resultado = esquemaEditarAlumno.safeParse(valores);
  if (!resultado.success) {
    return { ok: false, mensaje: "Revisa los campos marcados.", errores: z.flattenError(resultado.error).fieldErrors, valores };
  }

  try {
    await editarAlumno(sesion.colegio_id, resultado.data);
  } catch (error) {
    if (error instanceof ErrorMatricula) return { ok: false, mensaje: error.message, errores: {}, valores };
    const { codigo, regla } = errorPostgres(error);
    if (codigo === "23505" && regla === "alumnos_documento_unico") {
      return { ok: false, mensaje: null, errores: { numero_documento: ["Ya hay otro alumno con ese documento"] }, valores };
    }
    throw error;
  }

  revalidatePath("/matriculas", "layout");
  return { ok: true, mensaje: "Datos del alumno guardados", errores: {}, valores: {} };
}

export async function accionEditarApoderado(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = todo(datos);
  const sesion = await sesionConPermiso("matriculas.gestionar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores };

  const resultado = esquemaEditarApoderado.safeParse(valores);
  if (!resultado.success) {
    return { ok: false, mensaje: "Revisa los campos marcados.", errores: z.flattenError(resultado.error).fieldErrors, valores };
  }

  try {
    await editarApoderado(sesion.colegio_id, resultado.data);
  } catch (error) {
    if (error instanceof ErrorMatricula) return { ok: false, mensaje: error.message, errores: {}, valores };
    const { codigo, regla } = errorPostgres(error);
    if (codigo === "23505" && regla === "apoderados_documento_unico") {
      return {
        ok: false,
        mensaje: null,
        errores: { apoderado_numero_documento: ["Ya hay otro apoderado con ese documento"] },
        valores,
      };
    }
    throw error;
  }

  revalidatePath("/matriculas", "layout");
  return { ok: true, mensaje: "Datos del apoderado guardados", errores: {}, valores: {} };
}

// ===== Reincorporar y eliminar =====

export async function accionReincorporar(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = leer(datos, ["matricula_id", "seccion_id"]);
  const sesion = await sesionConPermiso("matriculas.gestionar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores };

  const resultado = esquemaReincorporar.safeParse(valores);
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores };

  try {
    const nueva = await reincorporar(sesion.colegio_id, resultado.data.matricula_id, resultado.data.seccion_id);
    revalidatePath("/", "layout");
    return { ok: true, mensaje: `Reincorporado en ${nueva.grado} ${nueva.seccion}`, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorMatricula) return { ok: false, mensaje: error.message, errores: {}, valores };
    const { codigo, regla } = errorPostgres(error);
    if (codigo === "23505" && regla === "matriculas_una_vigente_por_periodo") {
      return { ok: false, mensaje: "El alumno ya tiene otra matrícula vigente en este periodo.", errores: {}, valores };
    }
    throw error;
  }
}

export async function accionEliminarMatricula(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("matriculas.gestionar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores: {} };

  const resultado = z.uuid().safeParse(datos.get("matricula_id"));
  if (!resultado.success) return { ok: false, mensaje: "Datos inválidos.", errores: {}, valores: {} };

  try {
    const { alumnoBorrado, alumno_id } = await eliminarMatricula(sesion.colegio_id, resultado.data);
    // Si se borraron sus datos, tambien su foto
    if (alumnoBorrado) await borrarArchivoFoto(sesion.colegio_id, "alumnos", alumno_id);
    // Solo la lista y el resumen: la ficha ya no existe (el navegador se va a la lista)
    revalidatePath("/matriculas");
    revalidatePath("/panel");
    return {
      ok: true,
      mensaje: alumnoBorrado ? "Matrícula y datos del alumno eliminados" : "Matrícula eliminada",
      errores: {},
      valores: {},
    };
  } catch (error) {
    if (error instanceof ErrorMatricula) return { ok: false, mensaje: error.message, errores: {}, valores: {} };
    throw error;
  }
}


// ===== Foto del alumno =====

export async function accionFotoAlumno(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("matriculas.gestionar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores: {} };

  const alumnoId = z.uuid().safeParse(datos.get("alumno_id"));
  if (!alumnoId.success) return { ok: false, mensaje: "Datos inválidos.", errores: {}, valores: {} };

  try {
    if (datos.get("operacion") === "quitar") {
      await quitarFotoAlumno(sesion.colegio_id, alumnoId.data);
    } else {
      const foto = await leerFoto(datos.get("foto"));
      if (!foto) return { ok: false, mensaje: "Elige una foto.", errores: {}, valores: {} };
      await guardarFotoAlumno(sesion.colegio_id, alumnoId.data, foto);
    }
  } catch (error) {
    if (error instanceof ErrorFoto) return { ok: false, mensaje: error.message, errores: {}, valores: {} };
    throw error;
  }

  revalidatePath("/matriculas", "layout");
  return { ok: true, mensaje: null, errores: {}, valores: {} };
}