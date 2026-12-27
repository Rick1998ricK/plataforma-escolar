import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import Link from "next/link";
import { GraficoCobros } from "@/components/reportes/grafico-cobros";
import { exigirPermiso, tienePermiso } from "@/lib/auth/sesion";
import { formatearSoles } from "@/lib/dinero";
import {
  asistenciaPorSeccion,
  cobrosPorMes,
  matriculadosPorSeccion,
  morosidadPorSeccion,
  periodoParaReportes,
} from "@/lib/services/reportes";
import { cn } from "@/lib/utils";
import { leerParametros, MESES, moverMes, nombreDelMes } from "./parametros";

type Parametros = { searchParams: Promise<{ anio?: string; mes?: string }> };

export default async function PaginaReportes({ searchParams }: Parametros) {
  const sesion = await exigirPermiso("reportes.ver");
  const veDinero = await tienePermiso("pagos.ver");
  const { anio, mes, mesActual, anioActual } = leerParametros(await searchParams);
  const periodo = await periodoParaReportes(sesion.colegio_id);

  const [cobros, matriculados, morosidad, asistencia] = await Promise.all([
    veDinero ? cobrosPorMes(sesion.colegio_id, anio) : null,
    periodo ? matriculadosPorSeccion(sesion.colegio_id, periodo.id) : null,
    veDinero && periodo ? morosidadPorSeccion(sesion.colegio_id, periodo.id) : null,
    periodo ? asistenciaPorSeccion(sesion.colegio_id, periodo.id, mes) : null,
  ]);

  // Cada enlace conserva el otro parametro (cambiar el año no cambia el mes, y al reves)
  const enlace = (cambios: { anio?: number; mes?: string }) =>
    `/reportes?anio=${cambios.anio ?? anio}&mes=${cambios.mes ?? mes}`;
  const excel = (reporte: string) => `/reportes/descargar?reporte=${reporte}&anio=${anio}&mes=${mes}`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reportes</h1>
        <p className="text-sm text-muted-foreground">
          {periodo ? `Periodo ${periodo.nombre}` : "No hay un periodo académico activo"} · cada reporte se descarga en Excel
        </p>
      </div>

      {/* 1. Cobros por mes */}
      {cobros && (
        <Tarjeta
          titulo="Cobros por mes"
          detalle={`Recibos válidos (sin anulados) · total ${anio}: ${formatearSoles(cobros.reduce((t, m) => t + m.total_centimos, 0))}`}
          excel={excel("cobros")}
          control={
            <Selector
              anterior={enlace({ anio: anio - 1 })}
              siguiente={anio < anioActual ? enlace({ anio: anio + 1 }) : null}
              texto={String(anio)}
            />
          }
        >
          <GraficoCobros meses={cobros} mesActual={anio === anioActual ? Number(mesActual.slice(5)) : null} />
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver como tabla</summary>
            <Tabla
              columnas={["Mes", "Recibos", "Cobrado"]}
              filas={cobros.map((m) => [MESES[m.mes - 1], m.recibos, formatearSoles(m.total_centimos)])}
            />
          </details>
        </Tarjeta>
      )}

      {!periodo ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Activa un periodo académico en Estructura para ver matriculados, morosidad y asistencia.
        </p>
      ) : (
        <>
          {/* 2. Matriculados */}
          {matriculados && (
            <Tarjeta
              titulo="Matriculados por sección"
              detalle={`${matriculados.reduce((t, s) => t + s.total, 0)} alumnos con matrícula vigente`}
              excel={excel("matriculados")}
            >
              <Tabla
                columnas={["Sección", "Hombres", "Mujeres", "Total", "Libres"]}
                filas={matriculados.map((s) => [
                  `${s.etapa} · ${s.grado} ${s.seccion}`,
                  s.hombres,
                  s.mujeres,
                  s.total,
                  Math.max(s.vacantes - s.total, 0),
                ])}
                pie={[
                  "Total",
                  matriculados.reduce((t, s) => t + s.hombres, 0),
                  matriculados.reduce((t, s) => t + s.mujeres, 0),
                  matriculados.reduce((t, s) => t + s.total, 0),
                  matriculados.reduce((t, s) => t + Math.max(s.vacantes - s.total, 0), 0),
                ]}
              />
            </Tarjeta>
          )}

          {/* 3. Morosidad */}
          {morosidad && (
            <Tarjeta
              titulo="Morosidad por sección"
              detalle={`Deuda vencida al día de hoy: ${formatearSoles(morosidad.reduce((t, s) => t + s.deuda_centimos, 0))}`}
              excel={excel("morosidad")}
              control={
                <Link href="/pagos/morosidad" className="text-sm text-primary hover:underline">
                  Ver alumnos
                </Link>
              }
            >
              <Tabla
                columnas={["Sección", "Alumnos", "Con deuda", "Morosidad", "Deuda vencida"]}
                filas={morosidad.map((s) => [
                  `${s.etapa} · ${s.grado} ${s.seccion}`,
                  s.alumnos,
                  s.morosos,
                  <span key="p" className={cn(s.porcentaje >= 20 && "font-medium text-alerta")}>{s.porcentaje}%</span>,
                  formatearSoles(s.deuda_centimos),
                ])}
                pie={[
                  "Total",
                  morosidad.reduce((t, s) => t + s.alumnos, 0),
                  morosidad.reduce((t, s) => t + s.morosos, 0),
                  "",
                  formatearSoles(morosidad.reduce((t, s) => t + s.deuda_centimos, 0)),
                ]}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                «Con deuda» incluye a los retirados que dejaron cuotas vencidas; el porcentaje se calcula solo con los alumnos vigentes.
              </p>
            </Tarjeta>
          )}

          {/* 4. Asistencia del mes */}
          {asistencia && (
            <Tarjeta
              titulo="Asistencia por sección"
              detalle="Asistió = presente o tarde"
              excel={excel("asistencia")}
              control={
                <Selector
                  anterior={enlace({ mes: moverMes(mes, -1) })}
                  siguiente={mes < mesActual ? enlace({ mes: moverMes(mes, 1) }) : null}
                  texto={nombreDelMes(mes)}
                />
              }
            >
              <Tabla
                columnas={["Sección", "Días con lista", "Tardanzas", "Faltas", "Justificadas", "Asistencia"]}
                filas={asistencia.map((s) => [
                  `${s.etapa} · ${s.grado} ${s.seccion}`,
                  s.dias,
                  s.tarde,
                  s.falta,
                  s.justificada,
                  s.porcentaje === null ? (
                    <span key="p" className="text-muted-foreground">—</span>
                  ) : (
                    <span key="p" className={cn("font-medium", s.porcentaje >= 90 ? "text-exito" : "text-alerta")}>{s.porcentaje}%</span>
                  ),
                ])}
              />
            </Tarjeta>
          )}
        </>
      )}
    </div>
  );
}

function Tarjeta({
  titulo,
  detalle,
  excel,
  control,
  children,
}: {
  titulo: string;
  detalle: string;
  excel: string;
  control?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">{titulo}</h2>
          <p className="text-sm text-muted-foreground">{detalle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {control}
          {/* <a> normal (no Link): es una descarga de archivo, no una pagina */}
          <a
            href={excel}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm hover:bg-accent"
          >
            <Download className="size-4" />
            Excel
          </a>
        </div>
      </div>
      {children}
    </section>
  );
}

function Selector({ anterior, siguiente, texto }: { anterior: string; siguiente: string | null; texto: string }) {
  const boton = "inline-flex size-9 items-center justify-center rounded-lg border border-border";
  return (
    <div className="flex items-center gap-1">
      <Link href={anterior} aria-label="Anterior" className={cn(boton, "hover:bg-accent")}>
        <ChevronLeft className="size-4" />
      </Link>
      <span className="min-w-24 text-center text-sm font-medium first-letter:uppercase">{texto}</span>
      {siguiente ? (
        <Link href={siguiente} aria-label="Siguiente" className={cn(boton, "hover:bg-accent")}>
          <ChevronRight className="size-4" />
        </Link>
      ) : (
        <span className={cn(boton, "opacity-40")}>
          <ChevronRight className="size-4" />
        </span>
      )}
    </div>
  );
}

// Tabla simple: la primera columna a la izquierda, las demas (numeros) a la derecha
function Tabla({ columnas, filas, pie }: { columnas: string[]; filas: React.ReactNode[][]; pie?: React.ReactNode[] }) {
  if (filas.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Sin secciones en este periodo.</p>;
  const celda = (indice: number) => cn("px-3 py-2", indice === 0 ? "min-w-44 text-left" : "text-right tabular-nums whitespace-nowrap");
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-muted">
          <tr>
            {columnas.map((columna, indice) => (
              <th key={columna} className={cn(celda(indice), "font-semibold")}>
                {columna}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => (
            <tr key={i} className="border-t border-border">
              {fila.map((valor, indice) => (
                <td key={indice} className={celda(indice)}>
                  {valor}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {pie && (
          <tfoot className="border-t-2 border-border font-semibold">
            <tr>
              {pie.map((valor, indice) => (
                <td key={indice} className={celda(indice)}>
                  {valor}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}