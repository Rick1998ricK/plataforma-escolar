"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import {
  cambiarEstadoUsuario,
  crearUsuario,
  eliminarUsuario,
  ErrorUsuarios,
  guardarRolesUsuario,
} from "@/lib/services/usuarios";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { esquemaRolesUsuario, esquemaUsuario } from "@/lib/validaciones/usuarios";

const SIN_PERMISO: EstadoFormulario = { ok: false, mensaje: "No tienes permiso para gestionar usuarios.", errores: {}, valores: {} };

async function intentar(valores: Record<string, string>, operacion: () => Promise<string>): Promise<EstadoFormulario> {
  try {
    const mensaje = await operacion();
    revalidatePath("/usuarios", "layout");
    return { ok: true, mensaje, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorUsuarios) return { ok: false, mensaje: error.message, errores: {}, valores };
    throw error;
  }
}

export async function accionCrearUsuario(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  // La contrasena NO se devuelve en "valores": nunca vuelve al navegador
  const valores = {
    correo: String(datos.get("correo") ?? ""),
    nombres: String(datos.get("nombres") ?? ""),
    apellidos: String(datos.get("apellidos") ?? ""),
  };
  const sesion = await sesionConPermiso("usuarios.gestionar");
  if (!sesion) return SIN_PERMISO;

  const resultado = esquemaUsuario.safeParse({
    ...valores,
    contrasena: String(datos.get("contrasena") ?? ""),
    roles: datos.getAll("roles").map(String),
  });
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores };

  return intentar(valores, async () => {
    const { cuentaNueva } = await crearUsuario(sesion.colegio_id, resultado.data);
    return cuentaNueva
      ? `Usuario creado. Entrega a ${resultado.data.nombres} su correo y la contraseña temporal.`
      : `${resultado.data.nombres} ya tenía cuenta en la plataforma: entrará con su contraseña de siempre.`;
  });
}

export async function accionGuardarRolesUsuario(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("usuarios.gestionar");
  if (!sesion) return SIN_PERMISO;

  const resultado = esquemaRolesUsuario.safeParse({
    usuario_id: datos.get("usuario_id"),
    roles: datos.getAll("roles").map(String),
  });
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores: {} };

  return intentar({}, async () => {
    await guardarRolesUsuario(sesion.colegio_id, resultado.data.usuario_id, resultado.data.roles, sesion.usuario_id);
    return "Roles actualizados";
  });
}

const esquemaEstado = z.object({ usuario_id: z.uuid(), activo: z.enum(["si", "no"]) });

export async function accionCambiarEstadoUsuario(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("usuarios.gestionar");
  if (!sesion) return SIN_PERMISO;

  const resultado = esquemaEstado.safeParse({ usuario_id: datos.get("usuario_id"), activo: datos.get("activo") });
  if (!resultado.success) return { ok: false, mensaje: "Datos inválidos.", errores: {}, valores: {} };

  const activo = resultado.data.activo === "si";
  return intentar({}, async () => {
    await cambiarEstadoUsuario(sesion.colegio_id, resultado.data.usuario_id, activo, sesion.usuario_id);
    return activo ? "Usuario activado" : "Usuario desactivado";
  });
}

export async function accionEliminarUsuario(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("usuarios.gestionar");
  if (!sesion) return SIN_PERMISO;

  const resultado = z.uuid().safeParse(datos.get("usuario_id"));
  if (!resultado.success) return { ok: false, mensaje: "Datos inválidos.", errores: {}, valores: {} };

  return intentar({}, async () => {
    await eliminarUsuario(sesion.colegio_id, resultado.data, sesion.usuario_id);
    return "Usuario eliminado";
  });
}