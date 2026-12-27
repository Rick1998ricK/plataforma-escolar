import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/auth/sesion";
import { obtenerColegioActual } from "@/lib/services/colegios";

// Hojas para imprimir: sin menu ni cabecera, siempre en blanco
// (aunque el usuario use el modo oscuro). Revisa lo mismo que el panel.
export default async function LayoutImpresion({ children }: { children: React.ReactNode }) {
  const sesion = await obtenerSesion();
  const colegio = await obtenerColegioActual();
  if (!sesion || !colegio || colegio.id !== sesion.colegio_id) redirect("/panel");

  return (
    <div className="min-h-screen bg-zinc-200 py-6 text-zinc-900 [color-scheme:light] print:bg-white print:py-0">
      {/* Tamaño de hoja y margenes al imprimir */}
      <style>{"@page { size: A4; margin: 12mm; }"}</style>
      {children}
    </div>
  );
}