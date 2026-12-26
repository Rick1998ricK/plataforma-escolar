import { KeyRound } from "lucide-react";
import Link from "next/link";
import { BarraLateral } from "@/components/panel/barra-lateral";
import { BotonCerrarSesion } from "@/components/panel/boton-cerrar-sesion";
import { Cabecera } from "@/components/panel/cabecera";
import { NavegacionMovil } from "@/components/panel/navegacion-movil";
import { obtenerPermisos, obtenerSesion } from "@/lib/auth/sesion";
import { filtrarMenu } from "@/lib/navegacion";
import { obtenerColegioActual } from "@/lib/services/colegios";
import { obtenerDatosCabecera } from "@/lib/services/panel";
import { obtenerIniciales } from "@/lib/utils";

export default async function LayoutColegio({ children }: { children: React.ReactNode }) {
  const sesion = await obtenerSesion();
  const colegio = await obtenerColegioActual();

  // Cuenta desactivada, sin ficha en este colegio, o pulsera de otro colegio.
  // (Si no hay sesion, el vigilante ya lo mando al login antes de llegar aqui.)
  if (!sesion || !colegio || colegio.id !== sesion.colegio_id) {
    return (
      <main className="flex min-h-screen items-center justify-center p-4">
        <div className="max-w-sm rounded-xl border border-border bg-card p-6 text-center">
          <h1 className="text-lg font-semibold">No tienes acceso a este colegio</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Tu cuenta no está activa en esta institución. Si crees que es un error, comunícate con la dirección del colegio.
          </p>
          <div className="mt-4">
            <BotonCerrarSesion conTexto />
          </div>
        </div>
      </main>
    );
  }

  const permisos = await obtenerPermisos();
  const rutasPermitidas = filtrarMenu(permisos);
  const { nombreUsuario, periodoActivo, debeCambiarContrasena } = await obtenerDatosCabecera(sesion.usuario_id, colegio.id);

  // El color del colegio reemplaza al color de la plataforma solo dentro del panel
  const estiloColegio = colegio.color_primario
    ? ({ "--primary": colegio.color_primario, "--ring": colegio.color_primario } as React.CSSProperties)
    : undefined;

  return (
    <div style={estiloColegio} className="flex min-h-screen bg-background text-foreground">
      <BarraLateral
        nombreColegio={colegio.nombre}
        iniciales={obtenerIniciales(colegio.nombre)}
        rutasPermitidas={rutasPermitidas}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Cabecera
          nombreColegio={colegio.nombre}
          periodoActivo={periodoActivo}
          nombreUsuario={nombreUsuario || sesion.correo}
          iniciales={obtenerIniciales(nombreUsuario || sesion.correo)}
        />
        {debeCambiarContrasena && (
          <Link
            href="/cuenta"
            className="flex items-center gap-2 border-b border-alerta/30 bg-alerta/15 px-4 py-2.5 text-sm text-alerta md:px-8"
          >
            <KeyRound className="size-4 shrink-0" />
            Estás usando una contraseña temporal. Toca aquí para cambiarla.
          </Link>
        )}
        <main className="flex-1 px-4 py-6 pb-28 md:px-8 md:pb-8">{children}</main>
      </div>

      <NavegacionMovil rutasPermitidas={rutasPermitidas} />
    </div>
  );
}