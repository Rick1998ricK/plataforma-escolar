import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/auth/sesion";
import { obtenerDatosCabecera } from "@/lib/services/panel";
import { FormularioContrasena } from "./formulario-contrasena";

export default async function PaginaCuenta() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/panel");
  const { nombreUsuario, debeCambiarContrasena } = await obtenerDatosCabecera(sesion.usuario_id, sesion.colegio_id);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mi cuenta</h1>
        <p className="text-sm text-muted-foreground">
          {nombreUsuario} · {sesion.correo}
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Cambiar contraseña</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {debeCambiarContrasena
            ? "Estás usando la contraseña temporal que te entregaron. Cámbiala por una que solo tú conozcas."
            : "Tu contraseña es la misma en todos los colegios de la plataforma donde trabajas."}
        </p>
        <FormularioContrasena />
      </section>
    </div>
  );
}