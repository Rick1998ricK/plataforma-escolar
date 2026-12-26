"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import { cambiarSeccion, ErrorMatricula, retirarMatricula } from "@/lib/services/matriculas";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { esquemaCambioSeccion, esquemaRetiro } from "@/lib/validaciones/matriculas";

const SIN_PERMISO = "No tienes permiso para modificar matrículas.";

function leer(datos: FormData, campos: string[]) {
  return Object.fromEntries(campos.map((campo) => [campo, String(datos.get(campo) ?? "")]));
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