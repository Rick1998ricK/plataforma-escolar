"use client";

import { useActionState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import { ESTADO_FORMULARIO_INICIAL } from "@/lib/validaciones/estructura";
import { accionCambiarContrasena } from "./acciones";

export function FormularioContrasena() {
  const [estado, enviar, enviando] = useActionState(accionCambiarContrasena, ESTADO_FORMULARIO_INICIAL);

  return (
    <form action={enviar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Contraseña actual" nombre="actual" tipo="password" autoComplete="current-password" estado={estado} />
        <Campo etiqueta="Nueva contraseña" nombre="nueva" tipo="password" autoComplete="new-password" estado={estado} />
        <Campo etiqueta="Repite la nueva" nombre="repetir" tipo="password" autoComplete="new-password" estado={estado} />
      </div>
      <p className="text-xs text-muted-foreground">Mínimo 8 caracteres, con al menos una letra y un número.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enviando} className="h-11 px-5">
          {enviando ? "Cambiando…" : "Cambiar contraseña"}
        </Button>
        {estado.mensaje && <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>}
      </div>
    </form>
  );
}