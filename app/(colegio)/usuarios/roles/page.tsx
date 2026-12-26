import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { exigirPermiso } from "@/lib/auth/sesion";
import { listarRoles } from "@/lib/services/usuarios";
import { FormularioRol, TarjetaRol } from "./formularios-roles";

export default async function PaginaRoles() {
  const sesion = await exigirPermiso("usuarios.gestionar");
  const roles = await listarRoles(sesion.colegio_id);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-3">
        <Link href="/usuarios" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Usuarios
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">Roles y permisos</h1>
          <p className="text-sm text-muted-foreground">
            Cada rol es un cargo de tu colegio. Marca lo que puede hacer y luego asígnalo a las personas.
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-4 font-semibold">Nuevo rol</h2>
        <FormularioRol />
      </section>

      {roles.map((rol) => (
        <TarjetaRol key={rol.id} rol={rol} />
      ))}
    </div>
  );
}