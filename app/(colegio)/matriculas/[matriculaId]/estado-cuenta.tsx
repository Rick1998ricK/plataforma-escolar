"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import { centimosATexto, formatearRecibo, formatearSoles } from "@/lib/dinero";
import type { EstadoCuenta, EstadoCuota } from "@/lib/services/pagos";
import { cn, formatearFecha } from "@/lib/utils";
import { ESTADO_FORMULARIO_INICIAL } from "@/lib/validaciones/estructura";
import { METODOS_PAGO } from "@/lib/validaciones/pagos";
import { accionAnularPago, accionRegistrarPago } from "./acciones-pagos";

const ESTADOS_CUOTA: Record<EstadoCuota, { texto: string; clase: string }> = {
  pagada: { texto: "Pagada", clase: "bg-exito/15 text-exito" },
  por_vencer: { texto: "Por vencer", clase: "bg-alerta/15 text-alerta" },
  vencida: { texto: "Vencida", clase: "bg-peligro/15 text-peligro" },
};

type Props = {
  estadoCuenta: EstadoCuenta;
  puedeCobrar: boolean;
  puedeAnular: boolean;
  hoy: string;
};

export function EstadoCuentaAlumno({ estadoCuenta, puedeCobrar, puedeAnular, hoy }: Props) {
  const [cuotaAbierta, setCuotaAbierta] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const { cuotas, totales } = estadoCuenta;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="font-semibold">Estado de cuenta</h2>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Total titulo="Pagado" valor={totales.pagado} />
          <Total titulo="Por pagar" valor={totales.saldo} />
          <Total titulo="Vencido" valor={totales.vencido} peligro={totales.vencido > 0} />
        </div>
        {aviso && <p className="mt-3 rounded-lg bg-exito/15 px-3 py-2 text-sm text-exito">{aviso}</p>}
      </div>

      {cuotas.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">
          Todavía no tiene cuotas. Se crean desde Pagos → Conceptos y cuotas.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {cuotas.map((cuota) => {
            const estado = ESTADOS_CUOTA[cuota.estado];
            return (
              <li key={cuota.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{cuota.concepto}</p>
                      <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", estado.clase)}>{estado.texto}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Vence {formatearFecha(cuota.fecha_vencimiento)}
                      {cuota.descuento_centimos > 0 &&
                        ` · Descuento ${formatearSoles(cuota.descuento_centimos)} (${cuota.motivo_descuento})`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right tabular-nums">
                      <p className="font-semibold">{formatearSoles(cuota.saldo_centimos)}</p>
                      <p className="text-xs text-muted-foreground">de {formatearSoles(cuota.monto_centimos - cuota.descuento_centimos)}</p>
                    </div>
                    {puedeCobrar && cuota.saldo_centimos > 0 && (
                      <Button
                        type="button"
                        variant={cuotaAbierta === cuota.id ? "outline" : "default"}
                        className="h-11"
                        onClick={() => {
                          setAviso(null);
                          setCuotaAbierta(cuotaAbierta === cuota.id ? null : cuota.id);
                        }}
                      >
                        {cuotaAbierta === cuota.id ? "Cerrar" : "Cobrar"}
                      </Button>
                    )}
                  </div>
                </div>

                {cuota.pagos.length > 0 && (
                  <ul className="space-y-1 border-l-2 border-border pl-3 text-sm">
                    {cuota.pagos.map((pago) => (
                      <li key={pago.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className={cn("tabular-nums", pago.anulado && "text-muted-foreground line-through")}>
                          {formatearRecibo(pago.serie, pago.numero)} · {formatearFecha(pago.fecha_pago)} ·{" "}
                          {METODOS_PAGO.find((metodo) => metodo.valor === pago.metodo)?.texto}
                          {pago.numero_operacion && ` · Op. ${pago.numero_operacion}`} · {formatearSoles(pago.monto_centimos)}
                        </span>
                        {pago.anulado ? (
                          <span className="text-xs text-peligro">Anulado: {pago.motivo_anulacion}</span>
                        ) : (
                          puedeAnular && <BotonAnular pagoId={pago.id} recibo={formatearRecibo(pago.serie, pago.numero)} />
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {cuotaAbierta === cuota.id && (
                  <FormularioPago
                    key={cuota.id}
                    cuotaId={cuota.id}
                    saldo={cuota.saldo_centimos}
                    hoy={hoy}
                    alTerminar={(mensaje) => {
                      setCuotaAbierta(null);
                      setAviso(mensaje);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Total({ titulo, valor, peligro = false }: { titulo: string; valor: number; peligro?: boolean }) {
  return (
    <div className="rounded-lg bg-muted/60 p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className={cn("text-lg font-semibold tabular-nums", peligro && "text-peligro")}>{formatearSoles(valor)}</p>
    </div>
  );
}

type PropsPago = { cuotaId: string; saldo: number; hoy: string; alTerminar: (mensaje: string) => void };

function FormularioPago({ cuotaId, saldo, hoy, alTerminar }: PropsPago) {
  const [estado, enviar, enviando] = useActionState(accionRegistrarPago, ESTADO_FORMULARIO_INICIAL);

  useEffect(() => {
    if (estado.ok && estado.mensaje) alTerminar(estado.mensaje);
  }, [estado, alTerminar]);

  return (
    <form action={enviar} className="space-y-4 rounded-lg border border-border bg-background p-4">
      <input type="hidden" name="cuota_id" value={cuotaId} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Campo etiqueta="Monto (S/)" nombre="monto" valorInicial={centimosATexto(saldo)} estado={estado} />
        <Campo etiqueta="Fecha" nombre="fecha_pago" tipo="date" valorInicial={hoy} estado={estado} />
        <Campo etiqueta="Método" nombre="metodo" tipo="select" valorInicial="efectivo" opciones={METODOS_PAGO} estado={estado} />
        <Campo etiqueta="N.° de operación" nombre="numero_operacion" placeholder="Solo si no es efectivo" estado={estado} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enviando} className="h-11 px-5">
          {enviando ? "Registrando…" : "Registrar pago"}
        </Button>
        {estado.mensaje && !estado.ok && <p className="text-sm text-peligro">{estado.mensaje}</p>}
      </div>
    </form>
  );
}

function BotonAnular({ pagoId, recibo }: { pagoId: string; recibo: string }) {
  const [anulando, iniciar] = useTransition();

  function anular() {
    const motivo = window.prompt(`¿Por qué se anula el recibo ${recibo}? El pago quedará en el historial como anulado.`);
    if (motivo === null) return;

    iniciar(async () => {
      const datos = new FormData();
      datos.set("pago_id", pagoId);
      datos.set("motivo", motivo);
      const respuesta = await accionAnularPago(ESTADO_FORMULARIO_INICIAL, datos);
      if (!respuesta.ok && respuesta.mensaje) window.alert(respuesta.mensaje);
    });
  }

  return (
    <button
      type="button"
      onClick={anular}
      disabled={anulando}
      className="text-xs text-muted-foreground underline hover:text-peligro disabled:opacity-50"
    >
      {anulando ? "Anulando…" : "Anular"}
    </button>
  );
}