"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obtenerSesion } from "@/lib/auth/sesion";
import { marcarContrasenaCambiada } from "@/lib/services/usuarios";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { esquemaCambioContrasena } from "@/lib/validaciones/usuarios";

// Ninguna contrasena se devuelve al navegador: "valores" siempre va vacio
function falla(errores: Record<string, string[]>, mensaje: string | null = null): EstadoFormulario {
  return { ok: false, mensaje, errores, valores: {} };
}

export async function accionCambiarContrasena(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  // 1. ¿Quien es? (cualquier usuario activo puede cambiar SU contrasena)
  const sesion = await obtenerSesion();
  if (!sesion) return falla({}, "Tu sesión terminó. Vuelve a ingresar.");

  // 2. ¿Los datos tienen sentido?
  const resultado = esquemaCambioContrasena.safeParse({
    actual: String(datos.get("actual") ?? ""),
    nueva: String(datos.get("nueva") ?? ""),
    repetir: String(datos.get("repetir") ?? ""),
  });
  if (!resultado.success) return falla(z.flattenError(resultado.error).fieldErrors as Record<string, string[]>);

  // 3. Comprobar la contrasena actual: si alguien deja la sesion abierta,
  //    otra persona no puede cambiarle la contrasena sin conocerla
  const supabase = await crearClienteServidor();
  const { error: errorActual } = await supabase.auth.signInWithPassword({
    email: sesion.correo,
    password: resultado.data.actual,
  });
  if (errorActual) return falla({ actual: ["La contraseña actual no es correcta"] });

  // 4. Guardar la nueva en Supabase Auth y quitar el aviso de contrasena temporal
  const { error } = await supabase.auth.updateUser({ password: resultado.data.nueva });
  if (error) return falla({}, `No se pudo cambiar: ${error.message}`);

  await marcarContrasenaCambiada(sesion.usuario_id);
  revalidatePath("/", "layout");
  return { ok: true, mensaje: "Contraseña cambiada. Úsala desde tu próximo ingreso.", errores: {}, valores: {} };
}