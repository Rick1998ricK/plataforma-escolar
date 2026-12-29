"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import type { SeccionConVacantes } from "@/lib/services/matriculas";
import { ESTADO_FORMULARIO_INICIAL, type EstadoFormulario } from "@/lib/validaciones/estructura";
import { accionCambiarSeccion, accionEliminarMatricula, accionReincorporar, accionRetirar } from "./acciones";

type Props = {
  matriculaId: string;
  seccionActualId: string;
  etapaActualId: string;
  nombreAlumno: string;
  secciones: SeccionConVacantes[];
  hoy: string;
};

// Las secciones de la MISMA etapa que todavia tienen espacio (sin contar la actual)
function opcionesDeSuEtapa(secciones: SeccionConVacantes[], etapaId: string, excluir?: string) {
  return secciones
    .filter((seccion) => seccion.etapa_id === etapaId && seccion.id !== excluir && seccion.vacantes - seccion.ocupadas > 0)
    .map((seccion) => ({
      valor: seccion.id,
      texto: `${seccion.grado} ${seccion.seccion} · ${seccion.vacantes - seccion.ocupadas} libres`,
    }));
}

export function GestionMatricula({ matriculaId, seccionActualId, etapaActualId, nombreAlumno, secciones, hoy }: Props) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CambioSeccion matriculaId={matriculaId} seccionActualId={seccionActualId} etapaActualId={etapaActualId} secciones={secciones} />
      <Retiro matriculaId={matriculaId} nombreAlumno={nombreAlumno} hoy={hoy} />
    </div>
  );
}

function CambioSeccion({
  matriculaId,
  seccionActualId,
  etapaActualId,
  secciones,
}: Pick<Props, "matriculaId" | "seccionActualId" | "etapaActualId" | "secciones">) {
  const [estado, enviar, enviando] = useActionState(accionCambiarSeccion, ESTADO_FORMULARIO_INICIAL);
  const opciones = opcionesDeSuEtapa(secciones, etapaActualId, seccionActualId);

  return (
    <form action={enviar} className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="font-semibold">Cambiar de sección</h2>
        <p className="text-sm text-muted-foreground">Dentro de la misma etapa y periodo. Se revisan las vacantes.</p>
      </div>
      <input type="hidden" name="matricula_id" value={matriculaId} />
      {opciones.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay otras secciones de su etapa con vacantes.</p>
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
        <p className="text-sm text-muted-foreground">
          La vacante queda libre. Si vuelve en este mismo periodo, podrás reincorporarlo desde aquí.
        </p>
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

// ===== Para un retirado del periodo activo =====
export function Reincorporar({
  matriculaId,
  etapaActualId,
  secciones,
  nombreAlumno,
}: Pick<Props, "matriculaId" | "etapaActualId" | "secciones" | "nombreAlumno">) {
  const [estado, enviar, enviando] = useActionState(accionReincorporar, ESTADO_FORMULARIO_INICIAL);
  const opciones = opcionesDeSuEtapa(secciones, etapaActualId);

  function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    if (!window.confirm(`¿Reincorporar a ${nombreAlumno}? Su matrícula vuelve a estar activa.`)) evento.preventDefault();
  }

  return (
    <form action={enviar} onSubmit={confirmar} className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="font-semibold">Reincorporar</h2>
        <p className="text-sm text-muted-foreground">
          El alumno vuelve a clases en este periodo. Conserva sus pagos, notas y asistencia de antes.
        </p>
      </div>
      <input type="hidden" name="matricula_id" value={matriculaId} />
      {opciones.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay secciones de su etapa con vacantes.</p>
      ) : (
        <>
          <Campo etiqueta="Sección" nombre="seccion_id" tipo="select" opciones={opciones} estado={estado} />
          <Button type="submit" disabled={enviando} className="h-11">
            {enviando ? "Reincorporando…" : "Reincorporar"}
          </Button>
        </>
      )}
      {estado.mensaje && <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>}
    </form>
  );
}

// ===== Solo para una matricula hecha por error =====
export function EliminarMatricula({ matriculaId, nombreAlumno }: { matriculaId: string; nombreAlumno: string }) {
  const router = useRouter();
  const [estado, enviar, enviando] = useActionState(async (previo: EstadoFormulario, datos: FormData) => {
    const respuesta = await accionEliminarMatricula(previo, datos);
    // La ficha ya no existe: volvemos a la lista (direccion relativa: mismo subdominio)
    if (respuesta.ok) router.replace("/matriculas");
    return respuesta;
  }, ESTADO_FORMULARIO_INICIAL);

  function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    const pregunta =
      `¿Eliminar la matrícula de ${nombreAlumno}? Solo se puede si fue un error (sin pagos, notas ni asistencia). ` +
      "Si es su única matrícula, también se borran sus datos.";
    if (!window.confirm(pregunta)) evento.preventDefault();
  }

  return (
    <form action={enviar} onSubmit={confirmar} className="space-y-3 rounded-xl border border-peligro/30 bg-card p-5">
      <div>
        <h2 className="font-semibold">Eliminar matrícula</h2>
        <p className="text-sm text-muted-foreground">
          Solo para una matrícula registrada por error. Si el alumno dejó el colegio, usa Retiro: así queda su historial.
        </p>
      </div>
      <input type="hidden" name="matricula_id" value={matriculaId} />
      <Button
        type="submit"
        variant="outline"
        disabled={enviando || estado.ok}
        className="h-11 border-peligro/50 text-peligro hover:bg-peligro/10"
      >
        {enviando ? "Eliminando…" : estado.ok ? "Eliminada" : "Eliminar matrícula"}
      </Button>
      {estado.mensaje && <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>}
    </form>
  );
}