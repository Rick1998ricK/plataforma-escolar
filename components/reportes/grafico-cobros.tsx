import { formatearSoles } from "@/lib/dinero";
import { cn } from "@/lib/utils";

type Mes = { mes: number; total_centimos: number; recibos: number };
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"];

// Barras de cobros por mes, dibujadas con HTML (sin librerias).
// Una sola serie: un solo color (el del colegio). El mes mas alto lleva su monto escrito;
// los demas lo muestran al pasar el mouse o tocar la barra.
export function GraficoCobros({ meses, mesActual }: { meses: Mes[]; mesActual: number | null }) {
  const maximo = Math.max(...meses.map((m) => m.total_centimos), 0);
  const mesMayor = maximo > 0 ? meses.find((m) => m.total_centimos === maximo)!.mes : null;

  if (maximo === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No hay cobros registrados en este año.</p>;
  }

  return (
    <div className="relative">
      {/* Linea guia del maximo (recesiva) */}
      <div className="pointer-events-none absolute inset-x-0 top-6 border-t border-dashed border-border" />
      <div className="flex h-56 items-end gap-0.5 pt-6 sm:gap-1.5" role="list" aria-label="Cobros por mes">
        {meses.map((m) => {
          const alto = (m.total_centimos / maximo) * 100;
          const texto = `${MESES[m.mes - 1]}: ${formatearSoles(m.total_centimos)} · ${m.recibos} ${m.recibos === 1 ? "recibo" : "recibos"}`;
          return (
            <div
              key={m.mes}
              role="listitem"
              tabIndex={0}
              aria-label={texto}
              className="group relative flex h-full flex-1 flex-col justify-end outline-none"
            >
              {/* Etiqueta directa solo en el mes mas alto */}
              {m.mes === mesMayor && (
                <span className="absolute -top-5 left-1/2 hidden -translate-x-1/2 text-xs font-medium whitespace-nowrap text-foreground tabular-nums sm:block">
                  {formatearSoles(m.total_centimos)}
                </span>
              )}
              {/* Tooltip al pasar el mouse o enfocar */}
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-border bg-card px-2 py-1 text-xs whitespace-nowrap text-foreground shadow-md group-hover:block group-focus-visible:block">
                {texto}
              </span>
              <div
                className={cn(
                  "w-full rounded-t-[4px] bg-primary transition-opacity group-hover:opacity-80",
                  m.total_centimos === 0 && "bg-transparent",
                )}
                style={{ height: `${alto}%` }}
              />
            </div>
          );
        })}
      </div>
      {/* Eje de meses */}
      <div className="mt-1 flex gap-0.5 border-t border-border pt-1 sm:gap-1.5">
        {meses.map((m) => (
          <span
            key={m.mes}
            className={cn("flex-1 text-center text-[11px] text-muted-foreground", m.mes === mesActual && "font-semibold text-foreground")}
          >
            {MESES[m.mes - 1]}
          </span>
        ))}
      </div>
    </div>
  );
}