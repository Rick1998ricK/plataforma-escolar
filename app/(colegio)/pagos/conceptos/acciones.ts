"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import { db } from "@/lib/db";
import { crearConcepto, crearPensiones, eliminarConcepto, ErrorPagos, generarCuotas } from "@/lib/services/pagos";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { esquemaConcepto, esquemaPensiones } from "@/lib/validaciones/pagos";

const SIN_PERMISO = "No tienes permiso para configurar los pagos.";

function leer(datos: FormData, campos: string[]) {
  return Object.fromEntries(campos.map((campo) => [campo, String(datos.get(campo) ?? "")]));
}

// Ejecuta la operacion y traduce los errores esperados en mensajes
async function intentar(valores: Record<string, string>, operacion: () => Promise<string>): Promise<EstadoFormulario> {
  try {
    const mensaje = await operacion();
    revalidatePath("/pagos", "layout");
    return { ok: true, mensaje, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorPagos) return { ok: false, mensaje: error.message, errores: {}, valores };
    throw error;
  }
}

export async function accionCrearPensiones(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = leer(datos, ["periodo_id", "etapa_pension", "monto_pension", "mes_desde", "mes_hasta", "dia_vencimiento"]);
  const sesion = await sesionConPermiso("pagos.configurar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores };

  const resultado = esquemaPensiones.safeParse(valores);
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores };

  return intentar(valores, async () => {
    const total = await crearPensiones(sesion.colegio_id, resultado.data);
    return `Se crearon ${total} pensiones`;
  });
}

export async function accionCrearConcepto(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = leer(datos, ["periodo_id", "nombre", "tipo", "etapa_id", "monto", "fecha_vencimiento"]);
  const sesion = await sesionConPermiso("pagos.configurar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores };

  const resultado = esquemaConcepto.safeParse(valores);
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores };

  return intentar(valores, async () => {
    await crearConcepto(sesion.colegio_id, resultado.data);
    return `Concepto "${resultado.data.nombre}" creado`;
  });
}

export async function accionEliminarConcepto(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("pagos.configurar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores: {} };

  const resultado = z.uuid().safeParse(datos.get("concepto_id"));
  if (!resultado.success) return { ok: false, mensaje: "Datos inválidos.", errores: {}, valores: {} };

  return intentar({}, async () => {
    await eliminarConcepto(sesion.colegio_id, resultado.data);
    return "Concepto eliminado";
  });
}

export async function accionGenerarCuotas(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("pagos.configurar");
  if (!sesion) return { ok: false, mensaje: SIN_PERMISO, errores: {}, valores: {} };

  const resultado = z.uuid().safeParse(datos.get("periodo_id"));
  if (!resultado.success) return { ok: false, mensaje: "Datos inválidos.", errores: {}, valores: {} };

  return intentar({}, async () => {
    const total = await generarCuotas(db, sesion.colegio_id, resultado.data);
    return total === 0 ? "No faltaba ninguna cuota: todo estaba al día" : `Se crearon ${total} cuotas`;
  });
}