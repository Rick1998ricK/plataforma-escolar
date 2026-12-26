"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import { formatearRecibo } from "@/lib/dinero";
import { anularPago, ErrorPagos, registrarPago } from "@/lib/services/pagos";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { esquemaAnulacion, esquemaPago } from "@/lib/validaciones/pagos";

function leer(datos: FormData, campos: string[]) {
  return Object.fromEntries(campos.map((campo) => [campo, String(datos.get(campo) ?? "")]));
}

export async function accionRegistrarPago(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = leer(datos, ["cuota_id", "monto", "fecha_pago", "metodo", "numero_operacion"]);

  // 1. ¿Puede cobrar?
  const sesion = await sesionConPermiso("pagos.registrar");
  if (!sesion) return { ok: false, mensaje: "No tienes permiso para registrar pagos.", errores: {}, valores };

  // 2. ¿Los datos tienen sentido?
  const resultado = esquemaPago.safeParse(valores);
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores };

  // 3. Guardar y 4. redibujar
  try {
    const recibo = await registrarPago(sesion.colegio_id, sesion.usuario_id, resultado.data);
    revalidatePath("/matriculas", "layout");
    revalidatePath("/pagos", "layout");
    return { ok: true, mensaje: `Pago registrado · Recibo ${formatearRecibo(recibo.serie, recibo.numero)}`, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorPagos) return { ok: false, mensaje: error.message, errores: {}, valores };
    throw error;
  }
}

export async function accionAnularPago(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = leer(datos, ["pago_id", "motivo"]);

  const sesion = await sesionConPermiso("pagos.anular");
  if (!sesion) return { ok: false, mensaje: "No tienes permiso para anular pagos.", errores: {}, valores };

  const resultado = esquemaAnulacion.safeParse(valores);
  if (!resultado.success) {
    return { ok: false, mensaje: resultado.error.issues[0]?.message ?? "Datos inválidos.", errores: {}, valores };
  }

  try {
    const recibo = await anularPago(sesion.colegio_id, sesion.usuario_id, resultado.data.pago_id, resultado.data.motivo);
    revalidatePath("/matriculas", "layout");
    revalidatePath("/pagos", "layout");
    return { ok: true, mensaje: `Recibo ${formatearRecibo(recibo.serie, recibo.numero)} anulado`, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorPagos) return { ok: false, mensaje: error.message, errores: {}, valores };
    throw error;
  }
}