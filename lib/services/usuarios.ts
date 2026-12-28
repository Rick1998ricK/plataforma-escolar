import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { authUsers } from "drizzle-orm/supabase";
import { db } from "@/lib/db";
import { errorPostgres } from "@/lib/db/errores";
import { rol_permisos, roles, usuario_roles, usuarios } from "@/lib/db/schema";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import type { Permiso } from "@/lib/auth/permisos";
import type { DatosUsuario } from "@/lib/validaciones/usuarios";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).

export class ErrorUsuarios extends Error {}

type Transaccion = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Candado anti-encierro: despues de cualquier cambio debe quedar al menos un
// usuario ACTIVO que pueda gestionar usuarios. Si no, se deshace todo.
async function exigirUnAdministrador(tx: Transaccion, colegio_id: string) {
  const [fila] = await tx
    .select({ total: count() })
    .from(usuarios)
    .innerJoin(usuario_roles, eq(usuario_roles.usuario_id, usuarios.id))
    .innerJoin(rol_permisos, eq(rol_permisos.rol_id, usuario_roles.rol_id))
    .where(
      and(
        eq(usuarios.colegio_id, colegio_id),
        eq(usuarios.activo, true),
        eq(rol_permisos.permiso, "usuarios.gestionar"),
      ),
    );
  if ((fila?.total ?? 0) === 0) {
    throw new ErrorUsuarios("No se puede: el colegio se quedaría sin nadie que pueda gestionar usuarios.");
  }
}

// Candado personal: quien hace el cambio no puede quitarse a si mismo el poder
// de gestionar usuarios (aunque haya otro administrador). Asi nadie se encierra por error.
async function exigirQueSigasAdministrando(tx: Transaccion, colegio_id: string, yo: string) {
  const [fila] = await tx
    .select({ total: count() })
    .from(usuario_roles)
    .innerJoin(rol_permisos, eq(rol_permisos.rol_id, usuario_roles.rol_id))
    .where(
      and(
        eq(usuario_roles.usuario_id, yo),
        eq(usuario_roles.colegio_id, colegio_id),
        eq(rol_permisos.permiso, "usuarios.gestionar"),
      ),
    );
  if ((fila?.total ?? 0) === 0) {
    throw new ErrorUsuarios(
      "No puedes quitarte a ti mismo el permiso de gestionar usuarios. Si de verdad hace falta, pídeselo a otro administrador.",
    );
  }
}

// Los roles deben ser todos de este colegio
async function revisarRoles(tx: Transaccion, colegio_id: string, ids: string[]) {
  const encontrados = await tx
    .select({ id: roles.id })
    .from(roles)
    .where(and(eq(roles.colegio_id, colegio_id), inArray(roles.id, ids)));
  if (encontrados.length !== new Set(ids).size) throw new ErrorUsuarios("Algún rol elegido no existe. Recarga la página.");
}

// ===== Roles =====

export async function listarRoles(colegio_id: string) {
  const [listaRoles, permisos, usos] = await Promise.all([
    db.select().from(roles).where(eq(roles.colegio_id, colegio_id)).orderBy(asc(roles.nombre)),
    db.select().from(rol_permisos).where(eq(rol_permisos.colegio_id, colegio_id)),
    db
      .select({ rol_id: usuario_roles.rol_id, total: count() })
      .from(usuario_roles)
      .where(eq(usuario_roles.colegio_id, colegio_id))
      .groupBy(usuario_roles.rol_id),
  ]);

  return listaRoles.map((rol) => ({
    id: rol.id,
    nombre: rol.nombre,
    descripcion: rol.descripcion,
    permisos: permisos.filter((fila) => fila.rol_id === rol.id).map((fila) => fila.permiso),
    usuarios: usos.find((uso) => uso.rol_id === rol.id)?.total ?? 0,
  }));
}

export type RolConPermisos = Awaited<ReturnType<typeof listarRoles>>[number];

export async function crearRol(colegio_id: string, datos: { nombre: string; descripcion: string }) {
  await db.insert(roles).values({ colegio_id, nombre: datos.nombre, descripcion: datos.descripcion || null });
}

export async function guardarPermisosRol(colegio_id: string, rol_id: string, permisos: Permiso[], yo: string) {
  await db.transaction(async (tx) => {
    await revisarRoles(tx, colegio_id, [rol_id]);

    // Reemplazar: borrar los anteriores y poner los nuevos
    await tx.delete(rol_permisos).where(and(eq(rol_permisos.rol_id, rol_id), eq(rol_permisos.colegio_id, colegio_id)));
    if (permisos.length > 0) {
      await tx.insert(rol_permisos).values(permisos.map((permiso) => ({ rol_id, permiso, colegio_id })));
    }

    await exigirQueSigasAdministrando(tx, colegio_id, yo);
    await exigirUnAdministrador(tx, colegio_id);
  });
}

export async function eliminarRol(colegio_id: string, rol_id: string) {
  await db.transaction(async (tx) => {
    await revisarRoles(tx, colegio_id, [rol_id]);
    const [uso] = await tx.select({ total: count() }).from(usuario_roles).where(eq(usuario_roles.rol_id, rol_id));
    if ((uso?.total ?? 0) > 0) throw new ErrorUsuarios("No se puede eliminar: hay usuarios con este rol.");
    await tx.delete(roles).where(and(eq(roles.id, rol_id), eq(roles.colegio_id, colegio_id)));
  });
}

// ===== Usuarios =====

export async function listarUsuarios(colegio_id: string) {
  const [lista, asignaciones] = await Promise.all([
    db
      .select({
        id: usuarios.id,
        nombres: usuarios.nombres,
        apellidos: usuarios.apellidos,
        activo: usuarios.activo,
        correo: authUsers.email,
      })
      .from(usuarios)
      .innerJoin(authUsers, eq(authUsers.id, usuarios.auth_id))
      .where(eq(usuarios.colegio_id, colegio_id))
      .orderBy(sql`${usuarios.activo} desc`, asc(usuarios.apellidos), asc(usuarios.nombres)),
    db
      .select({ usuario_id: usuario_roles.usuario_id, rol_id: roles.id, rol: roles.nombre })
      .from(usuario_roles)
      .innerJoin(roles, eq(roles.id, usuario_roles.rol_id))
      .where(eq(usuario_roles.colegio_id, colegio_id)),
  ]);

  return lista.map((usuario) => ({
    ...usuario,
    roles: asignaciones.filter((fila) => fila.usuario_id === usuario.id).map(({ rol_id, rol }) => ({ id: rol_id, nombre: rol })),
  }));
}

export type UsuarioConRoles = Awaited<ReturnType<typeof listarUsuarios>>[number];

// Crea la cuenta (si no existe) y la ficha del usuario en este colegio.
// Si la persona ya tiene cuenta (por ejemplo, trabaja en otro colegio), se reutiliza.
export async function crearUsuario(colegio_id: string, datos: DatosUsuario) {
  const [existente] = await db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(sql`lower(${authUsers.email}) = ${datos.correo}`)
    .limit(1);

  let auth_id = existente?.id;
  let cuentaNueva = false;
  if (!auth_id) {
    const { data, error } = await crearClienteAdmin().auth.admin.createUser({
      email: datos.correo,
      password: datos.contrasena,
      email_confirm: true,
    });
    if (error || !data.user) throw new ErrorUsuarios(`No se pudo crear la cuenta: ${error?.message ?? "error desconocido"}`);
    auth_id = data.user.id;
    cuentaNueva = true;
  }

  try {
    await db.transaction(async (tx) => {
      await revisarRoles(tx, colegio_id, datos.roles);

      const [yaEsta] = await tx
        .select({ id: usuarios.id })
        .from(usuarios)
        .where(and(eq(usuarios.auth_id, auth_id), eq(usuarios.colegio_id, colegio_id)));
      if (yaEsta) throw new ErrorUsuarios("Esa persona ya es usuaria de este colegio.");

      const [usuario] = await tx
        .insert(usuarios)
        .values({
          auth_id,
          colegio_id,
          nombres: datos.nombres,
          apellidos: datos.apellidos,
          // Solo si le creamos la cuenta: su contrasena es temporal
          debe_cambiar_contrasena: cuentaNueva,
        })
        .returning({ id: usuarios.id });
      await tx.insert(usuario_roles).values(datos.roles.map((rol_id) => ({ usuario_id: usuario.id, rol_id, colegio_id })));
    });
  } catch (error) {
    // Si la ficha fallo, borramos la cuenta recien creada para no dejarla suelta
    if (cuentaNueva) await crearClienteAdmin().auth.admin.deleteUser(auth_id);
    throw error;
  }

  return { cuentaNueva };
}

export async function guardarRolesUsuario(colegio_id: string, usuario_id: string, ids: string[], yo: string) {
  await db.transaction(async (tx) => {
    const [usuario] = await tx
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(and(eq(usuarios.id, usuario_id), eq(usuarios.colegio_id, colegio_id)));
    if (!usuario) throw new ErrorUsuarios("No encontramos ese usuario.");
    await revisarRoles(tx, colegio_id, ids);

    await tx.delete(usuario_roles).where(eq(usuario_roles.usuario_id, usuario_id));
    await tx.insert(usuario_roles).values(ids.map((rol_id) => ({ usuario_id, rol_id, colegio_id })));

    if (usuario_id === yo) await exigirQueSigasAdministrando(tx, colegio_id, yo);
    await exigirUnAdministrador(tx, colegio_id);
  });
}

export async function cambiarEstadoUsuario(colegio_id: string, usuario_id: string, activo: boolean, yo: string) {
  if (usuario_id === yo && !activo) throw new ErrorUsuarios("No puedes desactivar tu propia cuenta.");

  await db.transaction(async (tx) => {
    const cambiados = await tx
      .update(usuarios)
      .set({ activo })
      .where(and(eq(usuarios.id, usuario_id), eq(usuarios.colegio_id, colegio_id)))
      .returning({ id: usuarios.id });
    if (cambiados.length === 0) throw new ErrorUsuarios("No encontramos ese usuario.");

    await exigirUnAdministrador(tx, colegio_id);
  });
}

// Elimina a un usuario que NUNCA registro nada (por ejemplo, creado por error).
// Si ya registro matriculas, cobros, notas o asistencia, la base de datos no lo deja
// (su nombre debe seguir en ese historial): en ese caso se desactiva.
export async function eliminarUsuario(colegio_id: string, usuario_id: string, yo: string) {
  if (usuario_id === yo) throw new ErrorUsuarios("No puedes eliminar tu propia cuenta.");

  let auth_id: string | undefined;
  try {
    await db.transaction(async (tx) => {
      const [borrado] = await tx
        .delete(usuarios)
        .where(and(eq(usuarios.id, usuario_id), eq(usuarios.colegio_id, colegio_id)))
        .returning({ auth_id: usuarios.auth_id });
      if (!borrado) throw new ErrorUsuarios("No encontramos ese usuario.");
      await exigirUnAdministrador(tx, colegio_id);
      auth_id = borrado.auth_id;
    });
  } catch (error) {
    // 23503 = otra tabla todavia apunta a este usuario (su historial)
    if (errorPostgres(error).codigo === "23503") {
      throw new ErrorUsuarios(
        "No se puede eliminar: ya registró matrículas, cobros, notas o asistencia. Desactívalo: no podrá entrar y su historial se conserva.",
      );
    }
    throw error;
  }

  // La cuenta de acceso se borra solo si no trabaja en otro colegio de la plataforma
  const [otraFicha] = await db.select({ total: count() }).from(usuarios).where(eq(usuarios.auth_id, auth_id!));
  if ((otraFicha?.total ?? 0) > 0) return { cuentaBorrada: false };
  const { error } = await crearClienteAdmin().auth.admin.deleteUser(auth_id!);
  return { cuentaBorrada: !error };
}

// Tras cambiar la contrasena: se quita el aviso en TODOS sus colegios,
// porque la cuenta (y la contrasena) es una sola
export async function marcarContrasenaCambiada(usuario_id: string) {
  await db
    .update(usuarios)
    .set({ debe_cambiar_contrasena: false })
    .where(eq(usuarios.auth_id, sql`(select ${usuarios.auth_id} from ${usuarios} where ${usuarios.id} = ${usuario_id})`));
}