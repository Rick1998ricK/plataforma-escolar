"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ESTADO_FORMULARIO_INICIAL, type EstadoFormulario } from "@/lib/validaciones/estructura";
import { accionEditarPeriodo, accionEliminarPeriodo } from "./acciones";
import { EntradaFecha } from "@/components/formularios/campo";

type Props = {
  periodo: {
    id: string;
    nombre: string;
    fecha_inicio: string;
    fecha_fin: string;
    estado: "planificado" | "activo" | "cerrado";
  };
};

// Botones "Editar" y "Eliminar" de la tarjeta de un periodo
export function EditarPeriodo({ periodo }: Props) {
  const [abierto, setAbierto] = useState(false);

  // Al guardar bien, se cierra el formulario
  const [estado, enviar, enviando] = useActionState(async (previo: EstadoFormulario, datos: FormData) => {
    const respuesta = await accionEditarPeriodo(previo, datos);
    if (respuesta.ok) setAbierto(false);
    return respuesta;
  }, ESTADO_FORMULARIO_INICIAL);

  const [eliminacion, eliminar, eliminando] = useActionState(accionEliminarPeriodo, ESTADO_FORMULARIO_INICIAL);

  function confirmarEliminar(evento: React.FormEvent<HTMLFormElement>) {
    if (!window.confirm(`¿Eliminar el periodo ${periodo.nombre}? Solo se puede si está vacío.`)) evento.preventDefault();
  }

  const editable = periodo.estado !== "cerrado";
  // Cada tarjeta necesita ids propios para que las etiquetas apunten a su campo
  const id = (campo: string) => `${campo}-${periodo.id}`;
  const valor = (campo: "nombre" | "fecha_inicio" | "fecha_fin") => estado.valores[campo] ?? periodo[campo];

  if (abierto) {
    return (
      <form action={enviar} className="space-y-3 rounded-lg border border-border bg-background p-3">
        <input type="hidden" name="periodo_id" value={periodo.id} />
        {(
          [
            ["nombre", "Nombre", "text"],
            ["fecha_inicio", "Fecha de inicio", "date"],
            ["fecha_fin", "Fecha de fin", "date"],
          ] as const
        ).map(([campo, etiqueta, tipo]) => (
          <div key={campo} className="space-y-1">
            <Label htmlFor={id(campo)}>{etiqueta}</Label>
            {tipo === "date" ? (
              <EntradaFecha
                key={valor(campo)}
                id={id(campo)}
                nombre={campo}
                valorInicial={valor(campo)}
                invalido={Boolean(estado.errores[campo])}
              />
            ) : (
              <Input
                id={id(campo)}
                name={campo}
                type={tipo}
                defaultValue={valor(campo)}
                aria-invalid={Boolean(estado.errores[campo])}
                className="h-10 w-full"
              />
            )}
            {estado.errores[campo]?.[0] && <p className="text-sm text-peligro">{estado.errores[campo]?.[0]}</p>}
          </div>
        ))}
        {estado.mensaje && !estado.ok && <p className="text-sm text-peligro">{estado.mensaje}</p>}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={enviando}>
            {enviando ? "Guardando…" : "Guardar"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setAbierto(false)}>
            Cancelar
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        {editable && (
          <button
            type="button"
            onClick={() => setAbierto(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <Pencil className="size-3.5" />
            Editar
          </button>
        )}
        <form action={eliminar} onSubmit={confirmarEliminar}>
          <input type="hidden" name="periodo_id" value={periodo.id} />
          <button
            type="submit"
            disabled={eliminando}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground hover:bg-peligro/15 hover:text-peligro disabled:opacity-50"
          >
            <Trash2 className="size-3.5" />
            {eliminando ? "Eliminando…" : "Eliminar"}
          </button>
        </form>
      </div>
      {estado.ok && estado.mensaje && <p className="text-sm text-exito">{estado.mensaje}</p>}
      {eliminacion.mensaje && !eliminacion.ok && <p className="text-sm text-peligro">{eliminacion.mensaje}</p>}
    </div>
  );
}