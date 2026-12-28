import { ChevronDown } from "lucide-react";
import { formatearSoles } from "@/lib/dinero";
import type { listarConceptos, listarEtapasDelPeriodo } from "@/lib/services/pagos";
import { formatearFecha } from "@/lib/utils";
import { TIPOS_CONCEPTO } from "@/lib/validaciones/pagos";
import { BotonEliminarConcepto } from "./formularios-conceptos";

type Concepto = Awaited<ReturnType<typeof listarConceptos>>[number];
type Etapa = Awaited<ReturnType<typeof listarEtapasDelPeriodo>>[number];

// Orden dentro de cada grupo: primero matricula, luego pensiones, luego otros;
// y en cada tipo, por fecha de vencimiento
const posicionTipo = (tipo: string) => TIPOS_CONCEPTO.findIndex((opcion) => opcion.valor === tipo);
function ordenar(lista: Concepto[]) {
  return [...lista].sort(
    (a, b) =>
      posicionTipo(a.tipo) - posicionTipo(b.tipo) ||
      a.fecha_vencimiento.localeCompare(b.fecha_vencimiento) ||
      a.nombre.localeCompare(b.nombre),
  );
}
const sumar = (lista: Concepto[]) => lista.reduce((total, concepto) => total + concepto.monto_centimos, 0);

// Los conceptos agrupados: "Todas las etapas" primero y luego cada etapa en su orden
export function ListaConceptos({ conceptos, etapas }: { conceptos: Concepto[]; etapas: Etapa[] }) {
  const comunes = ordenar(conceptos.filter((concepto) => concepto.etapa_id === null));

  const grupos = [
    {
      clave: "todas",
      titulo: "Todas las etapas",
      detalle: "Se cobran a todos los alumnos, de cualquier etapa",
      lista: comunes,
    },
    ...etapas.map((etapa) => {
      const propios = ordenar(conceptos.filter((concepto) => concepto.etapa_id === etapa.id));
      // Lo que paga en el año un alumno de esta etapa: sus conceptos + los de todas
      const total = sumar(propios) + sumar(comunes);
      return {
        clave: etapa.id,
        titulo: etapa.nombre,
        detalle:
          propios.length > 0
            ? `${formatearSoles(total)} por alumno en el año (incluye los de todas las etapas)`
            : "Sin conceptos propios todavía: crea su matrícula y pensiones",
        lista: propios,
      };
    }),
  ];

  return (
    <div className="divide-y divide-border">
      {grupos.map((grupo) => (
        <details key={grupo.clave} open={grupo.lista.length > 0} className="group">
          <summary className="flex cursor-pointer list-none items-center gap-3 bg-muted/40 px-5 py-3 hover:bg-muted [&::-webkit-details-marker]:hidden">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {grupo.titulo}{" "}
                <span className="font-normal text-muted-foreground">
                  ({grupo.lista.length} {grupo.lista.length === 1 ? "concepto" : "conceptos"})
                </span>
              </p>
              <p className="text-xs text-muted-foreground">{grupo.detalle}</p>
            </div>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>

          {grupo.lista.length === 0 ? (
            <p className="px-5 py-3 text-sm text-muted-foreground">Ningún concepto propio de esta etapa.</p>
          ) : (
            <ul className="divide-y divide-border">
              {grupo.lista.map((concepto) => (
                <li key={concepto.id} className="flex items-center gap-3 px-5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{concepto.nombre}</p>
                    <p className="text-xs text-muted-foreground">
                      {TIPOS_CONCEPTO.find((opcion) => opcion.valor === concepto.tipo)?.texto ?? concepto.tipo} · vence{" "}
                      {formatearFecha(concepto.fecha_vencimiento)}
                      {concepto.cuotas > 0 && ` · ${concepto.cuotas} cuotas`}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">{formatearSoles(concepto.monto_centimos)}</p>
                  {/* Sin boton: espacio vacio del mismo ancho, para que los montos queden alineados */}
                  {concepto.cuotas === 0 ? (
                    <BotonEliminarConcepto conceptoId={concepto.id} nombre={concepto.nombre} />
                  ) : (
                    <span className="size-9 shrink-0" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </details>
      ))}
    </div>
  );
}