"use client";

import { useActionState, useRef, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { AlumnoAsistencia } from "@/lib/services/asistencia";
import { cn } from "@/lib/utils";
import { ESTADOS_ASISTENCIA } from "@/lib/validaciones/asistencia";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";
import { ESTADO_FORMULARIO_INICIAL } from "@/lib/validaciones/estructura";
import { accionGuardarAsistencia } from "./acciones";

type Props = {
  seccionId: string;
  fecha: string;
  alumnos: AlumnoAsistencia[];
  editable: boolean;
};

// Color de cada estado cuando esta elegido
const COLOR: Record<string, string> = {
  presente: "has-[:checked]:bg-exito/20 has-[:checked]:text-exito has-[:checked]:border-exito",
  tarde: "has-[:checked]:bg-alerta/20 has-[:checked]:text-alerta has-[:checked]:border-alerta",
  falta: "has-[:checked]:bg-peligro/20 has-[:checked]:text-peligro has-[:checked]:border-peligro",
  justificada: "has-[:checked]:bg-primary/20 has-[:checked]:text-primary has-[:checked]:border-primary",
};

export function RegistroAsistencia({ seccionId, fecha, alumnos, editable }: Props) {
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(accionGuardarAsistencia, ESTADO_FORMULARIO_INICIAL);
  const [, iniciar] = useTransition();
  const formulario = useRef<HTMLFormElement>(null);

  // Se envia "a mano" para que, si algo falla, no se borre lo marcado
  function guardar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    iniciar(() => enviar(datos));
  }

  // Marca "Presente" a todos de un toque
  function todosPresentes() {
    formulario.current
      ?.querySelectorAll<HTMLInputElement>('input[type="radio"][value="presente"]')
      .forEach((radio) => (radio.checked = true));
  }

  return (
    <form ref={formulario} onSubmit={guardar} className="space-y-4">
      <input type="hidden" name="seccion_id" value={seccionId} />
      <input type="hidden" name="fecha" value={fecha} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {ESTADOS_ASISTENCIA.map((e) => `${e.letra}: ${e.texto}`).join(" · ")}
        </p>
        {editable && (
          <Button type="button" variant="outline" onClick={todosPresentes} className="h-9">
            Todos presentes
          </Button>
        )}
      </div>

      <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {alumnos.map((alumno, indice) => (
          <li
            key={alumno.matricula_id}
            className="grid gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center"
          >
            <input type="hidden" name="alumno" value={alumno.matricula_id} />
            <p className="min-w-0 text-sm">
              <span className="mr-2 inline-block w-6 text-right text-muted-foreground tabular-nums">{indice + 1}.</span>
              <span className="font-medium">
                {[alumno.apellido_paterno, alumno.apellido_materno].filter(Boolean).join(" ")}
              </span>
              , {alumno.nombres}
            </p>

            <fieldset disabled={!editable} className="grid grid-cols-4 gap-1 md:w-52">
              <legend className="sr-only">Asistencia</legend>
              {ESTADOS_ASISTENCIA.map((opcion) => (
                <label
                  key={opcion.valor}
                  title={opcion.texto}
                  className={cn(
                    "flex h-11 cursor-pointer items-center justify-center rounded-md border border-border text-sm font-semibold",
                    "has-[:disabled]:cursor-not-allowed",
                    COLOR[opcion.valor],
                  )}
                >
                  <input
                    type="radio"
                    name={`estado:${alumno.matricula_id}`}
                    value={opcion.valor}
                    defaultChecked={(alumno.estado ?? "presente") === opcion.valor}
                    className="sr-only"
                  />
                  {opcion.letra}
                </label>
              ))}
            </fieldset>

            <input
              type="text"
              name={`observacion:${alumno.matricula_id}`}
              defaultValue={alumno.observacion ?? ""}
              disabled={!editable}
              maxLength={200}
              placeholder="Observación (opcional)"
              aria-label={`Observación de ${alumno.nombres}`}
              className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base placeholder:text-muted-foreground disabled:opacity-60"
            />
          </li>
        ))}
      </ol>

      {editable && (
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/95 p-3 backdrop-blur md:bottom-4">
          <Button type="submit" disabled={enviando} className="h-11 px-6">
            {enviando ? "Guardando…" : "Guardar asistencia"}
          </Button>
          {estado.mensaje && <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>}
        </div>
      )}
    </form>
  );
}