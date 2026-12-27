import type { Libreta } from "@/lib/services/libreta";
import { cn } from "@/lib/utils";

type Props = {
  periodos: Libreta["periodos"];
  cuadro: Libreta["cuadro"];
  variante: "panel" | "hoja"; // panel = colores del tema; hoja = blanco y negro para imprimir
};

// Areas en filas, periodos en columnas
export function CuadroNotas({ periodos, cuadro, variante }: Props) {
  const hoja = variante === "hoja";
  const borde = hoja ? "border-zinc-400" : "border-border";

  return (
    <div className={cn("overflow-x-auto", !hoja && "rounded-lg border", borde)}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className={hoja ? "bg-zinc-100" : "bg-muted"}>
            <th className={cn("border-b px-3 py-2 text-left font-semibold", borde, hoja && "border")}>Área</th>
            {periodos.map((periodo) => (
              <th key={periodo.id} className={cn("border-b px-2 py-2 text-center font-semibold whitespace-nowrap", borde, hoja && "border")}>
                {periodo.nombre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cuadro.map((area) => (
            <tr key={area.id} className={cn(!hoja && "border-b last:border-b-0", borde)}>
              <td className={cn("px-3 py-2", hoja && "border", borde)}>{area.nombre}</td>
              {periodos.map((periodo) => {
                const letra = area.celdas[periodo.id]?.calificativo;
                return (
                  <td
                    key={periodo.id}
                    className={cn(
                      "px-2 py-2 text-center font-semibold tabular-nums",
                      hoja && "border",
                      borde,
                      !hoja && letra && (letra === "AD" || letra === "A" ? "text-exito" : "text-alerta"),
                      !letra && (hoja ? "text-zinc-400" : "text-muted-foreground"),
                    )}
                  >
                    {letra ?? "—"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Las conclusiones descriptivas que el docente escribio, agrupadas por periodo
export function ConclusionesNotas({ periodos, cuadro, variante }: Props) {
  const grupos = periodos
    .map((periodo) => ({
      periodo,
      lista: cuadro
        .map((area) => ({ area: area.nombre, celda: area.celdas[periodo.id] }))
        .filter((item) => item.celda?.conclusion),
    }))
    .filter((grupo) => grupo.lista.length > 0);

  if (grupos.length === 0) return null;
  const tenue = variante === "hoja" ? "text-zinc-600" : "text-muted-foreground";

  return (
    <div className="space-y-3">
      {grupos.map(({ periodo, lista }) => (
        <div key={periodo.id} className="break-inside-avoid">
          <h3 className="text-sm font-semibold">{periodo.nombre}</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {lista.map((item) => (
              <li key={item.area}>
                <span className="font-medium">
                  {item.area} ({item.celda!.calificativo}):
                </span>{" "}
                <span className={tenue}>{item.celda!.conclusion}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}