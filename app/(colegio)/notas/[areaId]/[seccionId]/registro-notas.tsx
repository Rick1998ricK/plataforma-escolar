"use client";

import { useActionState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { AlumnoConNota } from "@/lib/services/notas";
import { cn } from "@/lib/utils";
import { ESTADO_FORMULARIO_INICIAL } from "@/lib/validaciones/estructura";
import { CALIFICATIVOS, SIGNIFICADO_CALIFICATIVO } from "@/lib/validaciones/notas";
import { accionGuardarNotas } from "./acciones";

type Props = {
  areaId: string;
  seccionId: string;
  periodoId: string;
  alumnos: AlumnoConNota[];
  editable: boolean;
};

// Color de cada calificativo cuando esta elegido (los colores de estado acordados)
const COLOR: Record<string, string> = {
  AD: "has-[:checked]:bg-exito/20 has-[:checked]:text-exito has-[:checked]:border-exito",
  A: "has-[:checked]:bg-exito/20 has-[:checked]:text-exito has-[:checked]:border-exito",
  B: "has-[:checked]:bg-alerta/20 has-[:checked]:text-alerta has-[:checked]:border-alerta",
  C: "has-[:checked]:bg-alerta/20 has-[:checked]:text-alerta has-[:checked]:border-alerta",
  "": "has-[:checked]:bg-muted has-[:checked]:text-foreground has-[:checked]:border-border",
};

export function RegistroNotas({ areaId, seccionId, periodoId, alumnos, editable }: Props) {
  const [estado, enviar, enviando] = useActionState(accionGuardarNotas, ESTADO_FORMULARIO_INICIAL);
  const [, iniciar] = useTransition();

  // Se envia "a mano" (no con action=) para que, si algo falla,
  // el formulario NO se borre y el docente no pierda lo que marco
  function guardar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    iniciar(() => enviar(datos));
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <input type="hidden" name="area_id" value={areaId} />
      <input type="hidden" name="seccion_id" value={seccionId} />
      <input type="hidden" name="periodo_evaluacion_id" value={periodoId} />

      <p className="text-xs text-muted-foreground">
        {CALIFICATIVOS.map((letra) => `${letra}: ${SIGNIFICADO_CALIFICATIVO[letra]}`).join(" · ")}
      </p>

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

            <fieldset disabled={!editable} className="grid grid-cols-5 gap-1 md:w-64">
              <legend className="sr-only">Calificativo</legend>
              {["", ...CALIFICATIVOS].map((letra) => (
                <label
                  key={letra || "vacio"}
                  className={cn(
                    "flex h-11 cursor-pointer items-center justify-center rounded-md border border-border text-sm font-semibold",
                    "has-[:disabled]:cursor-not-allowed",
                    COLOR[letra],
                  )}
                  title={letra ? SIGNIFICADO_CALIFICATIVO[letra as (typeof CALIFICATIVOS)[number]] : "Sin nota"}
                >
                  <input
                    type="radio"
                    name={`nota:${alumno.matricula_id}`}
                    value={letra}
                    defaultChecked={(alumno.calificativo ?? "") === letra}
                    className="sr-only"
                  />
                  {letra || "—"}
                </label>
              ))}
            </fieldset>

            <input
              type="text"
              name={`conclusion:${alumno.matricula_id}`}
              defaultValue={alumno.conclusion ?? ""}
              disabled={!editable}
              maxLength={500}
              placeholder="Conclusión (recomendada en B y C)"
              aria-label={`Conclusión de ${alumno.nombres}`}
              className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base placeholder:text-muted-foreground disabled:opacity-60"
            />
          </li>
        ))}
      </ol>

      {editable && (
        // Barra fija abajo: el boton siempre a mano, aunque la lista sea larga
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/95 p-3 backdrop-blur md:bottom-4">
          <Button type="submit" disabled={enviando} className="h-11 px-6">
            {enviando ? "Guardando…" : "Guardar notas"}
          </Button>
          {estado.mensaje && <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>}
        </div>
      )}
    </form>
  );
}