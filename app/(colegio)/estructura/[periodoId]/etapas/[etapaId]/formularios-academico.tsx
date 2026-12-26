"use client";

import { Trash2 } from "lucide-react";
import { useActionState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PLANTILLAS_AREAS, PLANTILLAS_PERIODOS } from "@/lib/validaciones/academico";
import { ESTADO_FORMULARIO_INICIAL, type EstadoFormulario } from "@/lib/validaciones/estructura";
import {
  accionCambiarEstadoEvaluacion,
  accionCrearArea,
  accionCrearPeriodoEvaluacion,
  accionEliminarArea,
  accionEliminarPeriodoEvaluacion,
  accionGuardarAsignaciones,
  accionPlantillaAreas,
  accionPlantillaPeriodos,
} from "./acciones";

type Accion = (previo: EstadoFormulario, datos: FormData) => Promise<EstadoFormulario>;

function Mensaje({ estado }: { estado: EstadoFormulario }) {
  if (!estado.mensaje) return null;
  return <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>;
}

// Formulario con campos y un boton; el resto lo pone quien lo usa
function FormularioSimple({
  accion,
  etapaId,
  textoBoton,
  variante = "default",
  children,
}: {
  accion: Accion;
  etapaId: string;
  textoBoton: string;
  variante?: "default" | "outline";
  children: (estado: EstadoFormulario) => React.ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_FORMULARIO_INICIAL);
  return (
    <form action={enviar} className="space-y-3">
      <input type="hidden" name="etapa_id" value={etapaId} />
      {children(estado)}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={variante} disabled={enviando} className="h-11 px-5">
          {enviando ? "Guardando…" : textoBoton}
        </Button>
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

// Boton pequeño que envia un id (y opcionalmente un estado), con confirmacion
function BotonAccion({
  accion,
  id,
  extra,
  pregunta,
  etiqueta,
  peligro = false,
  children,
}: {
  accion: Accion;
  id: string;
  extra?: Record<string, string>;
  pregunta: string;
  etiqueta: string;
  peligro?: boolean;
  children: React.ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_FORMULARIO_INICIAL);
  return (
    <form
      action={enviar}
      onSubmit={(evento) => {
        if (!window.confirm(pregunta)) evento.preventDefault();
      }}
      className="inline-flex flex-col items-end"
    >
      <input type="hidden" name="id" value={id} />
      {Object.entries(extra ?? {}).map(([nombre, valor]) => (
        <input key={nombre} type="hidden" name={nombre} value={valor} />
      ))}
      <button
        type="submit"
        disabled={enviando}
        aria-label={etiqueta}
        className={cn(
          "flex h-9 items-center justify-center gap-1 rounded-md px-2 text-sm text-muted-foreground disabled:opacity-50",
          peligro ? "hover:bg-peligro/15 hover:text-peligro" : "hover:bg-accent hover:text-foreground",
        )}
      >
        {children}
      </button>
      {estado.mensaje && !estado.ok && <p className="max-w-48 text-right text-xs text-peligro">{estado.mensaje}</p>}
    </form>
  );
}

const OPCIONES_PLANTILLA_PERIODOS = Object.entries(PLANTILLAS_PERIODOS).map(([valor, { texto }]) => ({ valor, texto }));
const OPCIONES_PLANTILLA_AREAS = Object.entries(PLANTILLAS_AREAS).map(([valor, { texto }]) => ({ valor, texto }));

// ===== Periodos de evaluacion =====

type PeriodoEvaluacion = { id: string; nombre: string; fecha_inicio: string; fecha_fin: string; estado: "abierto" | "cerrado"; notas: number };

export function SeccionPeriodos({
  etapaId,
  periodos,
  editable,
  puedeCerrar,
  puedeReabrir,
  textoFechas,
}: {
  etapaId: string;
  periodos: PeriodoEvaluacion[];
  editable: boolean;
  puedeCerrar: boolean;
  puedeReabrir: boolean;
  textoFechas: Record<string, string>;
}) {
  return (
    <div className="space-y-4">
      {periodos.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {periodos.map((periodo) => (
            <li key={periodo.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{periodo.nombre}</p>
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-xs font-medium",
                      periodo.estado === "abierto" ? "bg-exito/15 text-exito" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {periodo.estado === "abierto" ? "Abierto" : "Cerrado"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {textoFechas[periodo.id]}
                  {periodo.notas > 0 && ` · ${periodo.notas} notas`}
                </p>
              </div>
              {periodo.estado === "abierto" && puedeCerrar && (
                <BotonAccion
                  accion={accionCambiarEstadoEvaluacion}
                  id={periodo.id}
                  extra={{ estado: "cerrado" }}
                  pregunta={`¿Cerrar "${periodo.nombre}"? Nadie podrá modificar sus notas.`}
                  etiqueta={`Cerrar ${periodo.nombre}`}
                >
                  Cerrar
                </BotonAccion>
              )}
              {periodo.estado === "cerrado" && puedeReabrir && (
                <BotonAccion
                  accion={accionCambiarEstadoEvaluacion}
                  id={periodo.id}
                  extra={{ estado: "abierto" }}
                  pregunta={`¿Reabrir "${periodo.nombre}"? Se podrán volver a modificar sus notas.`}
                  etiqueta={`Reabrir ${periodo.nombre}`}
                >
                  Reabrir
                </BotonAccion>
              )}
              {editable && periodo.notas === 0 && (
                <BotonAccion
                  accion={accionEliminarPeriodoEvaluacion}
                  id={periodo.id}
                  pregunta={`¿Eliminar "${periodo.nombre}"?`}
                  etiqueta={`Eliminar ${periodo.nombre}`}
                  peligro
                >
                  <Trash2 className="size-4" />
                </BotonAccion>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <div className="grid gap-6 lg:grid-cols-2">
          <FormularioSimple accion={accionPlantillaPeriodos} etapaId={etapaId} textoBoton="Crear de una vez">
            {(estado) => (
              <Campo
                etiqueta="Dividir el periodo académico en"
                nombre="plantilla_periodos"
                tipo="select"
                valorInicial="bimestres"
                opciones={OPCIONES_PLANTILLA_PERIODOS}
                estado={estado}
              />
            )}
          </FormularioSimple>
          <FormularioSimple accion={accionCrearPeriodoEvaluacion} etapaId={etapaId} textoBoton="Agregar periodo" variante="outline">
            {(estado) => (
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo etiqueta="Nombre" nombre="nombre_periodo" placeholder="I Semestre" estado={estado} />
                <Campo etiqueta="Inicio" nombre="fecha_inicio" tipo="date" estado={estado} />
                <Campo etiqueta="Fin" nombre="fecha_fin" tipo="date" estado={estado} />
              </div>
            )}
          </FormularioSimple>
        </div>
      )}
    </div>
  );
}

// ===== Areas =====

export function SeccionAreas({
  etapaId,
  areas,
  editable,
}: {
  etapaId: string;
  areas: { id: string; nombre: string; notas: number }[];
  editable: boolean;
}) {
  return (
    <div className="space-y-4">
      {areas.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {areas.map((area) => (
            <li key={area.id} className="flex items-center gap-1 rounded-lg border border-border bg-background py-1 pl-3 pr-1 text-sm">
              {area.nombre}
              {editable && area.notas === 0 && (
                <BotonAccion
                  accion={accionEliminarArea}
                  id={area.id}
                  pregunta={`¿Eliminar el área "${area.nombre}"? Se quitarán también sus docentes asignados.`}
                  etiqueta={`Eliminar ${area.nombre}`}
                  peligro
                >
                  <Trash2 className="size-4" />
                </BotonAccion>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <div className="grid gap-6 lg:grid-cols-2">
          <FormularioSimple accion={accionPlantillaAreas} etapaId={etapaId} textoBoton="Agregar sugeridas">
            {(estado) => (
              <Campo
                etiqueta="Áreas sugeridas del CNEB para"
                nombre="plantilla_areas"
                tipo="select"
                valorInicial="primaria"
                opciones={OPCIONES_PLANTILLA_AREAS}
                estado={estado}
              />
            )}
          </FormularioSimple>
          <FormularioSimple accion={accionCrearArea} etapaId={etapaId} textoBoton="Agregar área" variante="outline">
            {(estado) => <Campo etiqueta="Otra área" nombre="nombre_area" placeholder="Computación" estado={estado} />}
          </FormularioSimple>
        </div>
      )}
    </div>
  );
}

// ===== Asignaciones =====

export function SeccionAsignaciones({
  etapaId,
  areas,
  secciones,
  docentes,
  asignadas,
  editable,
}: {
  etapaId: string;
  areas: { id: string; nombre: string }[];
  secciones: { id: string; grado: string; seccion: string }[];
  docentes: { id: string; nombres: string; apellidos: string }[];
  asignadas: { area_id: string; seccion_id: string; usuario_id: string }[];
  editable: boolean;
}) {
  const [estado, enviar, enviando] = useActionState(accionGuardarAsignaciones, ESTADO_FORMULARIO_INICIAL);
  const docenteDe = (area_id: string, seccion_id: string) =>
    asignadas.find((fila) => fila.area_id === area_id && fila.seccion_id === seccion_id)?.usuario_id ?? "";

  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="etapa_id" value={etapaId} />
      <div className="grid gap-4 lg:grid-cols-2">
        {secciones.map((seccion) => (
          <fieldset key={seccion.id} className="space-y-2 rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-semibold">
              {seccion.grado} {seccion.seccion}
            </legend>
            {areas.map((area) => (
              <label key={area.id} className="grid grid-cols-[1fr_1.3fr] items-center gap-3 text-sm">
                <span className="truncate">{area.nombre}</span>
                <select
                  name={`docente:${area.id}:${seccion.id}`}
                  defaultValue={docenteDe(area.id, seccion.id)}
                  disabled={!editable}
                  className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-2 text-base"
                >
                  <option value="">Sin asignar</option>
                  {docentes.map((docente) => (
                    <option key={docente.id} value={docente.id}>
                      {docente.apellidos}, {docente.nombres}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      {editable && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={enviando} className="h-11 px-5">
            {enviando ? "Guardando…" : "Guardar asignaciones"}
          </Button>
          <Mensaje estado={estado} />
        </div>
      )}
    </form>
  );
}