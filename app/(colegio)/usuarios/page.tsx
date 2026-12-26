import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { exigirPermiso } from "@/lib/auth/sesion";
import { listarRoles, listarUsuarios } from "@/lib/services/usuarios";
import { FilaUsuario, FormularioUsuario } from "./formularios-usuarios";

export default async function PaginaUsuarios() {
  const sesion = await exigirPermiso("usuarios.gestionar");
  const [usuarios, roles] = await Promise.all([listarUsuarios(sesion.colegio_id), listarRoles(sesion.colegio_id)]);

  const opcionesRol = roles.map((rol) => ({
    valor: rol.id,
    texto: rol.nombre,
    ayuda: `${rol.permisos.length} ${rol.permisos.length === 1 ? "permiso" : "permisos"}`,
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Usuarios</h1>
          <p className="text-sm text-muted-foreground">Las personas que trabajan en el sistema y sus roles.</p>
        </div>
        <Link
          href="/usuarios/roles"
          className="inline-flex h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium hover:bg-accent"
        >
          <ShieldCheck className="size-4" />
          Roles y permisos
        </Link>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Nuevo usuario</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Entrega a la persona su correo y la contraseña temporal. Si ya tiene cuenta en otro colegio de la plataforma,
          se reutiliza y entra con su contraseña de siempre.
        </p>
        <FormularioUsuario roles={opcionesRol} />
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <h2 className="border-b border-border px-5 py-4 font-semibold">
          Usuarios del colegio <span className="text-muted-foreground">({usuarios.length})</span>
        </h2>
        <ul className="divide-y divide-border">
          {usuarios.map((usuario) => (
            <FilaUsuario key={usuario.id} usuario={usuario} roles={opcionesRol} esYo={usuario.id === sesion.usuario_id} />
          ))}
        </ul>
      </section>
    </div>
  );
}