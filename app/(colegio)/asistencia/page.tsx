import { CircleCheck, CircleDashed } from "lucide-react";
import Link from "next/link";
import { exigirPermiso } from "@/lib/auth/sesion";
import { listarSeccionesAsistencia } from "@/lib/services/asistencia";
import { hoyLima } from "@/lib/utils";
import { fechaLarga } from "./fechas";

export default async function PaginaAsistencia() {
  const sesion = await exigirPermiso("asistencia.registrar");
  const hoy = hoyLima();
  const lista = await listarSeccionesAsistencia(sesion.colegio_id, hoy);

  // Agrupar por etapa
  const grupos = new Map<string, typeof lista>();
  for (const seccion of lista) grupos.set(seccion.etapa, [...(grupos.get(seccion.etapa) ?? []), seccion]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Asistencia</h1>
        <p className="text-sm text-muted-foreground first-letter:uppercase">{fechaLarga(hoy)}</p>
      </div>

      {lista.length === 0 ? (
        <section className="rounded-xl border border-dashed border-border p-8 text-center">
          <h2 className="font-semibold">No hay secciones</h2>
          <p className="mt-1 text-sm text-muted-foreground">Activa un periodo académico y crea sus secciones en Estructura.</p>
        </section>
      ) : (
        [...grupos.entries()].map(([etapa, secciones]) => (
          <section key={etapa} className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">{etapa}</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {secciones.map((seccion) => {
                const tomada = seccion.alumnos > 0 && seccion.registrados >= seccion.alumnos;
                return (
                  <Link
                    key={seccion.id}
                    href={`/asistencia/${seccion.id}`}
                    className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 hover:border-primary"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {seccion.grado} {seccion.seccion}
                      </p>
                      <p className="text-xs text-muted-foreground">{seccion.alumnos} alumnos</p>
                    </div>
                    {tomada ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-exito">
                        <CircleCheck className="size-4" />
                        Lista tomada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <CircleDashed className="size-4" />
                        {seccion.registrados > 0 ? "Incompleta" : "Pendiente"}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}