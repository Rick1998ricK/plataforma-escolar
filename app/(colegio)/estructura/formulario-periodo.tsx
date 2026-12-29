"use client";

import { useActionState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import { ESTADO_FORMULARIO_INICIAL } from "@/lib/validaciones/estructura";
import { accionCrearPeriodo } from "./acciones";

export function FormularioPeriodo() {
  const [estado, enviar, enviando] = useActionState(accionCrearPeriodo, ESTADO_FORMULARIO_INICIAL);

  return (
    <form action={enviar} className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Nombre" nombre="nombre" placeholder="2027 o 2027-I" estado={estado} />
        <Campo etiqueta="Fecha de inicio" nombre="fecha_inicio" tipo="date" estado={estado} />
        <Campo etiqueta="Fecha de fin" nombre="fecha_fin" tipo="date" estado={estado} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enviando} className="h-11 px-5">
          {enviando ? "Creando…" : "Crear periodo"}
        </Button>
        {estado.mensaje && (
          <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>
        )}
      </div>
    </form>
  );
}