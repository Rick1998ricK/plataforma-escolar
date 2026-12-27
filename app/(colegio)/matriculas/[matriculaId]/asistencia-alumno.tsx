import { resumenAsistencia } from "@/lib/services/asistencia";
import { cn, formatearFecha } from "@/lib/utils";
import { ESTADOS_ASISTENCIA } from "@/lib/validaciones/asistencia";

// Seccion "Asistencia" de la ficha: cuantos dias de cada estado y las ultimas inasistencias
export async function AsistenciaAlumno({ colegioId, matriculaId }: { colegioId: string; matriculaId: string }) {
  const { totales, dias, porcentaje, ultimas } = await resumenAsistencia(colegioId, matriculaId);

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Asistencia</h2>
        {porcentaje !== null && (
          <p className={cn("text-sm font-medium", porcentaje >= 90 ? "text-exito" : "text-alerta")}>
            {porcentaje}% de asistencia · {dias} días registrados
          </p>
        )}
      </div>

      {dias === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay asistencia registrada.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ESTADOS_ASISTENCIA.map((estado) => (
              <div key={estado.valor} className="rounded-lg bg-muted px-3 py-2">
                <p className="text-xs text-muted-foreground">{estado.texto}</p>
                <p className="text-lg font-semibold tabular-nums">{totales[estado.valor]}</p>
              </div>
            ))}
          </div>

          {ultimas.length > 0 && (
            <div>
              <h3 className="mb-1 text-sm font-medium">Últimas tardanzas y faltas</h3>
              <ul className="divide-y divide-border text-sm">
                {ultimas.map((fila) => (
                  <li key={fila.fecha} className="flex flex-wrap justify-between gap-x-3 py-2">
                    <span>
                      {formatearFecha(fila.fecha)}
                      {fila.observacion && <span className="text-muted-foreground"> · {fila.observacion}</span>}
                    </span>
                    <span
                      className={cn(
                        "font-medium",
                        fila.estado === "falta" ? "text-peligro" : fila.estado === "tarde" ? "text-alerta" : "text-primary",
                      )}
                    >
                      {ESTADOS_ASISTENCIA.find((e) => e.valor === fila.estado)?.texto}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}