import { formatearSoles } from "@/lib/dinero";
import type { listarConceptos, listarEtapasDelPeriodo } from "@/lib/services/pagos";
import { formatearFecha } from "@/lib/utils";
import { TIPOS_CONCEPTO } from "@/lib/validaciones/pagos";
import { BotonEliminarConcepto } from "./formularios-conceptos";

type Concepto = Awaited<ReturnType<typeof listarConceptos>>[number];
type Etapa = Awaited<ReturnType<typeof listarEtapasDelPeriodo>>[number];

// Orden dentro de cada tarjeta: primero matricula, luego pensiones, luego otros;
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

// Una tarjeta por etapa: "Todas las etapas" primero y luego cada etapa en su orden
export function ListaConceptos({ conceptos, etapas }: { conceptos: Concepto[]; etapas: Etapa[] }) {
  const comunes = ordenar(conceptos.filter((concepto) => concepto.etapa_id === null));

  const tarjetas = [
    {
      clave: "todas",
      titulo: "Todas las etapas",
      lista: comunes,
      monto: comunes.length > 0 ? formatearSoles(sumar(comunes)) : null,
      ayuda: "se suma a cada etapa",
    },
    ...etapas.map((etapa) => {
      const propios = ordenar(conceptos.filter((concepto) => concepto.etapa_id === etapa.id));
      return {
        clave: etapa.id,
        titulo: etapa.nombre,
        lista: propios,
        // Lo que paga en el año un alumno de esta etapa: sus conceptos + los de todas
        monto: propios.length > 0 ? formatearSoles(sumar(propios) + sumar(comunes)) : null,
        ayuda: "por alumno al año",
      };
    }),
  ];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {tarjetas.map((tarjeta) => (
        <article key={tarjeta.clave} className="overflow-hidden rounded-xl border border-border bg-card">
          <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <h3 className="font-semibold">{tarjeta.titulo}</h3>
              <p className="text-xs text-muted-foreground">
                {tarjeta.lista.length} {tarjeta.lista.length === 1 ? "concepto" : "conceptos"}
              </p>
            </div>
            {tarjeta.monto && (
              <div className="shrink-0 text-right">
                <p className="font-semibold tabular-nums">{tarjeta.monto}</p>
                <p className="text-xs text-muted-foreground">{tarjeta.ayuda}</p>
              </div>
            )}
          </header>

          {tarjeta.lista.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted-foreground">
              {tarjeta.clave === "todas"
                ? "Ninguno. Aquí van los conceptos que pagan todos, como la agenda o la APAFA."
                : "Sin conceptos todavía: crea su matrícula y pensiones."}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {tarjeta.lista.map((concepto) => (
                <li key={concepto.id} className="flex items-center gap-3 px-5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{concepto.nombre}</p>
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
        </article>
      ))}
    </div>
  );
}