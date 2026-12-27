"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obtenerSesion, tienePermiso } from "@/lib/auth/sesion";
import { ErrorNotas, guardarNotas } from "@/lib/services/notas";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { esquemaNotas } from "@/lib/validaciones/notas";

export async function accionGuardarNotas(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  // 1. ¿Quien es y puede registrar notas?
  const sesion = await obtenerSesion();
  const [registra, gestiona] = await Promise.all([tienePermiso("notas.registrar"), tienePermiso("notas.gestionar")]);
  if (!sesion || (!registra && !gestiona)) {
    return { ok: false, mensaje: "No tienes permiso para registrar notas.", errores: {}, valores: {} };
  }

  // 2. Armar la lista: por cada alumno llega "nota:<id>" y "conclusion:<id>"
  const ids = datos.getAll("alumno").map(String);
  const resultado = esquemaNotas.safeParse({
    area_id: datos.get("area_id"),
    seccion_id: datos.get("seccion_id"),
    periodo_evaluacion_id: datos.get("periodo_evaluacion_id"),
    filas: ids.map((id) => ({
      matricula_id: id,
      calificativo: String(datos.get(`nota:${id}`) ?? "") || null,
      conclusion: String(datos.get(`conclusion:${id}`) ?? ""),
    })),
  });
  if (!resultado.success) {
    const problema = resultado.error.issues[0];
    return { ok: false, mensaje: problema?.message ?? "Datos inválidos.", errores: z.flattenError(resultado.error).fieldErrors, valores: {} };
  }

  // 3. Guardar y 4. redibujar
  try {
    const { guardadas, borradas } = await guardarNotas(sesion.colegio_id, sesion.usuario_id, gestiona, resultado.data);
    revalidatePath("/notas", "layout");
    const partes = [`${guardadas} ${guardadas === 1 ? "nota guardada" : "notas guardadas"}`];
    if (borradas > 0) partes.push(`${borradas} ${borradas === 1 ? "borrada" : "borradas"}`);
    return { ok: true, mensaje: partes.join(" · "), errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorNotas) return { ok: false, mensaje: error.message, errores: {}, valores: {} };
    throw error;
  }
}