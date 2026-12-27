"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import { ErrorAsistencia, guardarAsistencia } from "@/lib/services/asistencia";
import { esquemaAsistencia } from "@/lib/validaciones/asistencia";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";

export async function accionGuardarAsistencia(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  // 1. ¿Puede pasar lista?
  const sesion = await sesionConPermiso("asistencia.registrar");
  if (!sesion) return { ok: false, mensaje: "No tienes permiso para registrar asistencia.", errores: {}, valores: {} };

  // 2. Armar la lista: por cada alumno llega "estado:<id>" y "observacion:<id>"
  const ids = datos.getAll("alumno").map(String);
  const resultado = esquemaAsistencia.safeParse({
    seccion_id: datos.get("seccion_id"),
    fecha: datos.get("fecha"),
    filas: ids.map((id) => ({
      matricula_id: id,
      estado: datos.get(`estado:${id}`),
      observacion: String(datos.get(`observacion:${id}`) ?? ""),
    })),
  });
  if (!resultado.success) {
    const problema = resultado.error.issues[0];
    return { ok: false, mensaje: problema?.message ?? "Datos inválidos.", errores: z.flattenError(resultado.error).fieldErrors, valores: {} };
  }

  // 3. Guardar y 4. redibujar
  try {
    const total = await guardarAsistencia(sesion.colegio_id, sesion.usuario_id, resultado.data);
    revalidatePath("/asistencia", "layout");
    return { ok: true, mensaje: `Asistencia guardada · ${total} alumnos`, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorAsistencia) return { ok: false, mensaje: error.message, errores: {}, valores: {} };
    throw error;
  }
}