"use client";

import { useActionState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import type { SeccionConVacantes } from "@/lib/services/matriculas";
import { ESTADO_FORMULARIO_INICIAL } from "@/lib/validaciones/estructura";
import { accionCambiarSeccion, accionRetirar } from "./acciones";

type Props = {
  matriculaId: string;
  seccionActualId: string;
  nombreAlumno: string;
  secciones: SeccionConVacantes[];
  hoy: string;
};

export function GestionMatricula({ matriculaId, seccionActualId, nombreAlumno, secciones, hoy }: Props) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CambioSeccion matriculaId={matriculaId} seccionActualId={seccionActualId} secciones={secciones} />
      <Retiro matriculaId={matriculaId} nombreAlumno={nombreAlumno} hoy={hoy} />
    </div>
  );
}

function CambioSeccion({ matriculaId, seccionActualId, secciones }: Omit<Props, "nombreAlumno" | "hoy">) {
  const [estado, enviar, enviando] = useActionState(accionCambiarSeccion, ESTADO_FORMULARIO_INICIAL);

  // Solo otras secciones que todavia tengan espacio
  const opciones = secciones
    .filter((seccion) => seccion.id !== seccionActualId && seccion.vacantes - seccion.ocupadas > 0)
    .map((seccion) => ({
      valor: seccion.id,
      texto: `${seccion.grado} ${seccion.seccion} · ${seccion.vacantes - seccion.ocupadas} libres`,
    }));

  return (
    <form action={enviar} className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="font-semibold">Cambiar de sección</h2>
        <p className="text-sm text-muted-foreground">Dentro del mismo periodo. Se revisan las vacantes.</p>
      </div>
      <input type="hidden" name="matricula_id" value={matriculaId} />
      {opciones.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay otras secciones con vacantes.</p>
      ) : (
        <>
          <Campo etiqueta="Nueva sección" nombre="seccion_id" tipo="select" opciones={opciones} estado={estado} />
          <Button type="submit" variant="outline" disabled={enviando} className="h-11">
            {enviando ? "Cambiando…" : "Cambiar sección"}
          </Button>
        </>
      )}
      {estado.mensaje && <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>}
    </form>
  );
}

const TIPOS_SALIDA = [
  { valor: "retirada", texto: "Retiro" },
  { valor: "trasladada", texto: "Traslado a otra institución" },
];

function Retiro({ matriculaId, nombreAlumno, hoy }: Pick<Props, "matriculaId" | "nombreAlumno" | "hoy">) {
  const [estado, enviar, enviando] = useActionState(accionRetirar, ESTADO_FORMULARIO_INICIAL);

  function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    const pregunta = `¿Registrar la salida de ${nombreAlumno}? Su vacante quedará libre y la matrícula pasará al historial.`;
    if (!window.confirm(pregunta)) evento.preventDefault();
  }

  return (
    <form action={enviar} onSubmit={confirmar} className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="font-semibold">Retiro o traslado</h2>
        <p className="text-sm text-muted-foreground">La vacante queda libre. Esta acción no se puede deshacer.</p>
      </div>
      <input type="hidden" name="matricula_id" value={matriculaId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Tipo" nombre="tipo" tipo="select" valorInicial="retirada" opciones={TIPOS_SALIDA} estado={estado} />
        <Campo etiqueta="Fecha" nombre="fecha_retiro" tipo="date" valorInicial={hoy} estado={estado} />
        <Campo etiqueta="Motivo" nombre="motivo_retiro" placeholder="Cambio de domicilio" estado={estado} clase="sm:col-span-2" />
      </div>
      <Button
        type="submit"
        variant="outline"
        disabled={enviando}
        className="h-11 border-peligro/50 text-peligro hover:bg-peligro/10"
      >
        {enviando ? "Registrando…" : "Registrar salida"}
      </Button>
      {estado.mensaje && !estado.ok && <p className="text-sm text-peligro">{estado.mensaje}</p>}
    </form>
  );
}