import { ArrowLeft } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { z } from "zod";
import { EntradaFecha } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import { exigirPermiso } from "@/lib/auth/sesion";
import { formatearRecibo, formatearSoles } from "@/lib/dinero";
import { cajaDelDia } from "@/lib/services/pagos";
import { cn, formatearFecha, hoyLima } from "@/lib/utils";
import { METODOS_PAGO } from "@/lib/validaciones/pagos";

const textoMetodo = (metodo: string) => METODOS_PAGO.find((opcion) => opcion.valor === metodo)?.texto ?? metodo;

export default async function PaginaCaja({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const sesion = await exigirPermiso("pagos.ver");
  const { fecha: pedida } = await searchParams;
  const fecha = z.iso.date().safeParse(pedida).success ? pedida! : hoyLima();

  const { recibos, porMetodo, total } = await cajaDelDia(sesion.colegio_id, fecha);
  const anulados = recibos.filter((recibo) => recibo.anulado).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-3">
        <Link href="/pagos" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Pagos
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Caja del día</h1>
            <p className="text-sm text-muted-foreground">{formatearFecha(fecha)}</p>
          </div>
          <Form action="/pagos/caja" className="flex items-end gap-2">
            <EntradaFecha key={fecha} nombre="fecha" valorInicial={fecha} etiquetaAccesible="Fecha" className="w-44" />
            <Button type="submit" variant="outline" className="h-11">
              Ver
            </Button>
          </Form>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Total cobrado</h2>
          <p className="text-3xl font-semibold tabular-nums">{formatearSoles(total)}</p>
        </div>
        {porMetodo.length > 0 && (
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {porMetodo.map(([metodo, monto]) => (
              <div key={metodo} className="rounded-lg bg-muted/60 p-3">
                <dt className="text-xs text-muted-foreground">{textoMetodo(metodo)}</dt>
                <dd className="font-semibold tabular-nums">{formatearSoles(monto)}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          {recibos.length - anulados} recibos válidos{anulados > 0 && ` · ${anulados} anulados (no suman)`}
        </p>
      </section>

      {recibos.length === 0 ? (
        <section className="rounded-xl border border-dashed border-border p-8 text-center">
          <h2 className="font-semibold">Sin cobros este día</h2>
          <p className="mt-1 text-sm text-muted-foreground">Elige otra fecha para ver su caja.</p>
        </section>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card text-sm">
          {recibos.map((recibo) => (
            <li key={recibo.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3", recibo.anulado && "text-muted-foreground")}>
              <span className={cn("w-28 shrink-0 font-medium tabular-nums", recibo.anulado && "line-through")}>
                {formatearRecibo(recibo.serie, recibo.numero)}
              </span>
              <div className="min-w-0 flex-1">
                <Link href={`/matriculas/${recibo.matricula_id}`} className="hover:text-primary hover:underline">
                  {recibo.apellido_paterno}, {recibo.nombres}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {recibo.concepto} · {textoMetodo(recibo.metodo)}
                  {recibo.numero_operacion && ` · Op. ${recibo.numero_operacion}`}
                  {recibo.cajero && ` · Cobró ${recibo.cajero}`}
                  {recibo.anulado && ` · Anulado: ${recibo.motivo_anulacion}`}
                </p>
              </div>
              <span className={cn("font-semibold tabular-nums", recibo.anulado && "line-through")}>
                {formatearSoles(recibo.monto_centimos)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}