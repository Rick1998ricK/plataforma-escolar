import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirPermiso } from "@/lib/auth/sesion";
import { listarSeccionesActivas, obtenerConsolidado } from "@/lib/services/libreta";
import { cn } from "@/lib/utils";

type Parametros = { searchParams: Promise<{ seccion?: string; periodo?: string }> };

export default async function PaginaConsolidado({ searchParams }: Parametros) {
  const sesion = await exigirPermiso("notas.gestionar");
  const { seccion: seccionId, periodo: periodoId } = await searchParams;

  // Paso 1: elegir la seccion
  if (!seccionId) {
    const lista = await listarSeccionesActivas(sesion.colegio_id);
    const grupos = new Map<string, typeof lista>();
    for (const seccion of lista) grupos.set(seccion.etapa, [...(grupos.get(seccion.etapa) ?? []), seccion]);

    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Encabezado titulo="Consolidado de notas" detalle="Elige una sección para ver qué notas faltan antes de cerrar el periodo." />
        {lista.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            El periodo activo todavía no tiene secciones.
          </p>
        ) : (
          [...grupos.entries()].map(([etapa, secciones]) => (
            <section key={etapa} className="space-y-2">
              <h2 className="text-sm font-semibold text-muted-foreground">{etapa}</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {secciones.map((seccion) => (
                  <Link
                    key={seccion.id}
                    href={`/notas/consolidado?seccion=${seccion.id}`}
                    className="flex min-h-12 items-center rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium hover:border-primary"
                  >
                    {seccion.grado} {seccion.seccion}
                  </Link>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    );
  }

  // Paso 2: la tabla de la seccion
  if (!z.uuid().safeParse(seccionId).success) notFound();
  const datos = await obtenerConsolidado(sesion.colegio_id, seccionId, periodoId);
  if (!datos) notFound();

  const porcentaje = datos.esperadas ? Math.round((datos.registradas / datos.esperadas) * 100) : 0;
  const incompletas = datos.columnas.filter((columna) => columna.faltan > 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Encabezado
        titulo={`Consolidado · ${datos.grado} ${datos.seccion}`}
        detalle={datos.etapa}
        volver="/notas/consolidado"
        textoVolver="Secciones"
      />

      {datos.periodos.length === 0 || datos.columnas.length === 0 ? (
        <p className="rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
          Esta etapa todavía no tiene áreas o periodos de evaluación. Créalos en Estructura → Áreas y evaluación.
        </p>
      ) : (
        <>
          <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Periodos de evaluación">
            {datos.periodos.map((p) => (
              <Link
                key={p.id}
                href={`/notas/consolidado?seccion=${datos.id}&periodo=${p.id}`}
                aria-current={p.id === datos.periodo?.id ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm",
                  p.id === datos.periodo?.id
                    ? "border-primary bg-primary/15 font-medium text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {p.estado === "cerrado" && <Lock className="size-3.5" />}
                {p.nombre}
              </Link>
            ))}
          </nav>

          {datos.filas.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Esta sección no tiene alumnos matriculados.
            </p>
          ) : (
            <>
              {/* Avance */}
              <section className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    {datos.registradas} de {datos.esperadas} notas registradas
                  </p>
                  <p className={cn("text-sm font-medium", porcentaje === 100 ? "text-exito" : "text-alerta")}>{porcentaje}%</p>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn("h-full rounded-full", porcentaje === 100 ? "bg-exito" : "bg-alerta")}
                    style={{ width: `${porcentaje}%` }}
                  />
                </div>
                {incompletas.length > 0 ? (
                  <ul className="mt-4 space-y-1 text-sm">
                    {incompletas.map((columna) => (
                      <li key={columna.id} className="flex flex-wrap justify-between gap-x-3">
                        <span>
                          <span className="font-medium">{columna.nombre}</span>
                          <span className="text-muted-foreground">
                            {" · "}
                            {columna.docentes.length ? columna.docentes.join(", ") : "sin docente asignado"}
                          </span>
                        </span>
                        <span className="text-alerta">
                          faltan {columna.faltan}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-exito">Todas las notas de este periodo están completas.</p>
                )}
              </section>

              {/* Tabla: alumnos en filas, areas en columnas */}
              <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-muted">
                      <th className="sticky left-0 z-10 min-w-48 bg-muted px-3 py-2 text-left font-semibold">Alumno</th>
                      {datos.columnas.map((columna) => (
                        <th key={columna.id} className="min-w-20 px-2 py-2 text-center align-bottom text-xs font-semibold">
                          {columna.nombre}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {datos.filas.map((fila, indice) => (
                      <tr key={fila.matricula_id} className="border-t border-border">
                        <td className="sticky left-0 z-10 bg-card px-3 py-2">
                          <Link href={`/libreta/${fila.matricula_id}`} className="hover:text-primary">
                            <span className="mr-2 text-muted-foreground tabular-nums">{indice + 1}.</span>
                            <span className="font-medium">
                              {[fila.apellido_paterno, fila.apellido_materno].filter(Boolean).join(" ")}
                            </span>
                            , {fila.nombres}
                          </Link>
                        </td>
                        {fila.notas.map((letra, posicion) => (
                          <td
                            key={datos.columnas[posicion].id}
                            className={cn(
                              "px-2 py-2 text-center font-semibold",
                              !letra && "bg-alerta/15 text-alerta",
                              letra && (letra === "AD" || letra === "A" ? "text-exito" : "text-alerta"),
                            )}
                          >
                            {letra ?? "·"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                Las celdas con «·» son notas que faltan. Toca el nombre de un alumno para ver su libreta.
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Encabezado({ titulo, detalle, volver = "/notas", textoVolver = "Notas" }: { titulo: string; detalle: string; volver?: string; textoVolver?: string }) {
  return (
    <div className="space-y-3">
      <Link href={volver} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        {textoVolver}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">{titulo}</h1>
        <p className="text-sm text-muted-foreground">{detalle}</p>
      </div>
    </div>
  );
}