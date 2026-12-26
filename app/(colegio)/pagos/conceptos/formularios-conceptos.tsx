"use client";

import { Trash2 } from "lucide-react";
import { useActionState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import { ESTADO_FORMULARIO_INICIAL, type EstadoFormulario } from "@/lib/validaciones/estructura";
import { MESES, TIPOS_CONCEPTO } from "@/lib/validaciones/pagos";
import { accionCrearConcepto, accionCrearPensiones, accionEliminarConcepto, accionGenerarCuotas } from "./acciones";

type Opcion = { valor: string; texto: string };

const OPCIONES_MES: Opcion[] = MESES.map((mes, indice) => ({
  valor: String(indice + 1),
  texto: mes[0].toUpperCase() + mes.slice(1),
}));

function Mensaje({ estado }: { estado: EstadoFormulario }) {
  if (!estado.mensaje) return null;
  return <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>;
}

export function FormularioPensiones({ periodoId, etapas }: { periodoId: string; etapas: Opcion[] }) {
  const [estado, enviar, enviando] = useActionState(accionCrearPensiones, ESTADO_FORMULARIO_INICIAL);

  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="periodo_id" value={periodoId} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Campo etiqueta="Etapa" nombre="etapa_pension" tipo="select" valorInicial="todas" opciones={etapas} estado={estado} />
        <Campo etiqueta="Monto (S/)" nombre="monto_pension" placeholder="350.00" estado={estado} />
        <Campo etiqueta="Desde" nombre="mes_desde" tipo="select" valorInicial="3" opciones={OPCIONES_MES} estado={estado} />
        <Campo etiqueta="Hasta" nombre="mes_hasta" tipo="select" valorInicial="12" opciones={OPCIONES_MES} estado={estado} />
        <Campo etiqueta="Vence el día" nombre="dia_vencimiento" valorInicial="30" estado={estado} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enviando} className="h-11 px-5">
          {enviando ? "Creando…" : "Crear pensiones"}
        </Button>
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

export function FormularioConcepto({ periodoId, etapas }: { periodoId: string; etapas: Opcion[] }) {
  const [estado, enviar, enviando] = useActionState(accionCrearConcepto, ESTADO_FORMULARIO_INICIAL);

  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="periodo_id" value={periodoId} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Campo etiqueta="Nombre" nombre="nombre" placeholder="Matrícula 2027" estado={estado} />
        <Campo etiqueta="Tipo" nombre="tipo" tipo="select" valorInicial="matricula" opciones={TIPOS_CONCEPTO} estado={estado} />
        <Campo etiqueta="Etapa" nombre="etapa_id" tipo="select" valorInicial="todas" opciones={etapas} estado={estado} />
        <Campo etiqueta="Monto (S/)" nombre="monto" placeholder="300.00" estado={estado} />
        <Campo etiqueta="Vence" nombre="fecha_vencimiento" tipo="date" estado={estado} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={enviando} className="h-11 px-5">
          {enviando ? "Creando…" : "Crear concepto"}
        </Button>
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

export function BotonEliminarConcepto({ conceptoId, nombre }: { conceptoId: string; nombre: string }) {
  const [estado, enviar, enviando] = useActionState(accionEliminarConcepto, ESTADO_FORMULARIO_INICIAL);

  function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    if (!window.confirm(`¿Eliminar "${nombre}"?`)) evento.preventDefault();
  }

  return (
    <form action={enviar} onSubmit={confirmar} className="inline-flex flex-col items-end">
      <input type="hidden" name="concepto_id" value={conceptoId} />
      <button
        type="submit"
        disabled={enviando}
        className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-peligro/15 hover:text-peligro disabled:opacity-50"
        aria-label={`Eliminar ${nombre}`}
      >
        <Trash2 className="size-4" />
      </button>
      {estado.mensaje && !estado.ok && <p className="max-w-48 text-right text-xs text-peligro">{estado.mensaje}</p>}
    </form>
  );
}

export function BotonGenerarCuotas({ periodoId }: { periodoId: string }) {
  const [estado, enviar, enviando] = useActionState(accionGenerarCuotas, ESTADO_FORMULARIO_INICIAL);

  return (
    <form action={enviar} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="periodo_id" value={periodoId} />
      <Button type="submit" disabled={enviando} className="h-11 px-5">
        {enviando ? "Generando…" : "Generar cuotas"}
      </Button>
      <Mensaje estado={estado} />
    </form>
  );
}