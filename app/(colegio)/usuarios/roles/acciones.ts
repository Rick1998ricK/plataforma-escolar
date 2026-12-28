"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionConPermiso } from "@/lib/auth/sesion";
import { errorPostgres } from "@/lib/db/errores";
import { crearRol, eliminarRol, ErrorUsuarios, guardarPermisosRol } from "@/lib/services/usuarios";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { esquemaPermisosRol, esquemaRol } from "@/lib/validaciones/usuarios";

const SIN_PERMISO: EstadoFormulario = { ok: false, mensaje: "No tienes permiso para gestionar roles.", errores: {}, valores: {} };

async function intentar(valores: Record<string, string>, operacion: () => Promise<string>): Promise<EstadoFormulario> {
  try {
    const mensaje = await operacion();
    revalidatePath("/usuarios", "layout");
    return { ok: true, mensaje, errores: {}, valores: {} };
  } catch (error) {
    if (error instanceof ErrorUsuarios) return { ok: false, mensaje: error.message, errores: {}, valores };
    const { codigo, regla } = errorPostgres(error);
    if (codigo === "23505" && regla === "roles_colegio_nombre_unico") {
      return { ok: false, mensaje: null, errores: { nombre: ["Ya existe un rol con ese nombre"] }, valores };
    }
    throw error;
  }
}

export async function accionCrearRol(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const valores = { nombre: String(datos.get("nombre") ?? ""), descripcion: String(datos.get("descripcion") ?? "") };
  const sesion = await sesionConPermiso("usuarios.gestionar");
  if (!sesion) return SIN_PERMISO;

  const resultado = esquemaRol.safeParse(valores);
  if (!resultado.success) return { ok: false, mensaje: null, errores: z.flattenError(resultado.error).fieldErrors, valores };

  return intentar(valores, async () => {
    await crearRol(sesion.colegio_id, resultado.data);
    return `Rol "${resultado.data.nombre}" creado. Ahora marca sus permisos.`;
  });
}

export async function accionGuardarPermisos(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("usuarios.gestionar");
  if (!sesion) return SIN_PERMISO;

  const resultado = esquemaPermisosRol.safeParse({
    rol_id: datos.get("rol_id"),
    permisos: datos.getAll("permisos").map(String),
  });
  if (!resultado.success) return { ok: false, mensaje: "Datos inválidos.", errores: {}, valores: {} };

  return intentar({}, async () => {
    await guardarPermisosRol(sesion.colegio_id, resultado.data.rol_id, resultado.data.permisos, sesion.usuario_id);
    return "Permisos guardados";
  });
}

export async function accionEliminarRol(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await sesionConPermiso("usuarios.gestionar");
  if (!sesion) return SIN_PERMISO;

  const resultado = z.uuid().safeParse(datos.get("rol_id"));
  if (!resultado.success) return { ok: false, mensaje: "Datos inválidos.", errores: {}, valores: {} };

  return intentar({}, async () => {
    await eliminarRol(sesion.colegio_id, resultado.data);
    return "Rol eliminado";
  });
}