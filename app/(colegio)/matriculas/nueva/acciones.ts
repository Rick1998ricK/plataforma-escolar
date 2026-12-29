"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import { errorPostgres } from "@/lib/db/errores";
import { ErrorFoto, guardarFotoAlumno, leerFoto } from "@/lib/services/fotos";
import { ErrorMatricula, matricular } from "@/lib/services/matriculas";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { esquemaAlumnoNuevo, esquemaApoderado, esquemaMatricula } from "@/lib/validaciones/matriculas";

export async function accionMatricular(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  // Guardamos todo lo escrito para devolverlo si algo falla (la foto no: es un archivo)
  const valores = Object.fromEntries(
    [...datos.entries()].filter(([clave, valor]) => typeof valor === "string" && !clave.startsWith("$")),
  ) as Record<string, string>;

  // 1. ¿Quien es y puede matricular?
  const sesion = await sesionConPermiso("matriculas.gestionar");
  if (!sesion) return { ok: false, mensaje: "No tienes permiso para matricular.", errores: {}, valores };

  // 2. ¿Los datos tienen sentido? Se revisan las tres partes y se juntan los errores
  const base = esquemaMatricula.safeParse(valores);
  const esNuevo = valores.alumno_nuevo === "si";
  const alumno = esNuevo ? esquemaAlumnoNuevo.safeParse(valores) : null;
  const conApoderado = Boolean(valores.apoderado_numero_documento?.trim());
  const apoderado = conApoderado ? esquemaApoderado.safeParse(valores) : null;

  const errores = {
    ...(base.success ? {} : z.flattenError(base.error).fieldErrors),
    ...(alumno && !alumno.success ? z.flattenError(alumno.error).fieldErrors : {}),
    ...(apoderado && !apoderado.success ? z.flattenError(apoderado.error).fieldErrors : {}),
  };
  if (!base.success || (alumno && !alumno.success) || (apoderado && !apoderado.success)) {
    return { ok: false, mensaje: "Revisa los campos marcados.", errores, valores };
  }

  // La foto (opcional) se revisa ANTES de matricular: si no es una imagen, no se guarda nada
  let foto: Awaited<ReturnType<typeof leerFoto>> = null;
  try {
    foto = await leerFoto(datos.get("foto"));
  } catch (error) {
    if (error instanceof ErrorFoto) return { ok: false, mensaje: error.message, errores: {}, valores };
    throw error;
  }

  // 3. Guardar (todo dentro de una transaccion)
  try {
    const resultado = await matricular(sesion.colegio_id, sesion.usuario_id, {
      tipo_documento: base.data.tipo_documento,
      numero_documento: base.data.numero_documento,
      seccion_id: base.data.seccion_id,
      alumnoNuevo: alumno?.success ? alumno.data : null,
      apoderado: apoderado?.success ? apoderado.data : null,
    });

    // La foto va despues: si falla, la matricula ya quedo hecha y se puede subir desde la ficha
    let avisoFoto = "";
    if (foto) {
      try {
        await guardarFotoAlumno(sesion.colegio_id, resultado.alumno_id, foto);
      } catch (error) {
        avisoFoto = ` La foto no se pudo guardar${error instanceof ErrorFoto ? ` (${error.message})` : ""}: súbela desde su ficha.`;
      }
    }

    // 4. Redibujar las pantallas que muestran matriculas
    revalidatePath("/matriculas");
    return {
      ok: true,
      mensaje: `Matriculado en ${resultado.grado} ${resultado.seccion}.${avisoFoto}`,
      errores: {},
      valores: {},
    };
  } catch (error) {
    if (error instanceof ErrorMatricula) return { ok: false, mensaje: error.message, errores: {}, valores };

    const { codigo, regla } = errorPostgres(error);
    if (codigo === "23505" && regla === "matriculas_una_vigente_por_periodo") {
      return { ok: false, mensaje: "Este alumno ya está matriculado en el periodo activo.", errores: {}, valores };
    }
    if (codigo === "23505" && regla === "alumnos_documento_unico") {
      return {
        ok: false,
        mensaje: "Este alumno se acaba de registrar desde otra computadora. Vuelve a buscarlo por su documento.",
        errores: {},
        valores,
      };
    }
    throw error;
  }
}