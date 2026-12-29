"use client";

import { Pencil } from "lucide-react";
import { useActionState, useState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import type { Ficha } from "@/lib/services/matriculas";
import { ESTADO_FORMULARIO_INICIAL, type EstadoFormulario } from "@/lib/validaciones/estructura";
import { PARENTESCOS, TIPOS_DOCUMENTO } from "@/lib/validaciones/matriculas";
import { accionEditarAlumno, accionEditarApoderado } from "./acciones";

const OPCIONES_SEXO = [
  { valor: "hombre", texto: "Hombre" },
  { valor: "mujer", texto: "Mujer" },
];
const OPCIONES_PARENTESCO = PARENTESCOS.map((parentesco) => ({ valor: parentesco, texto: parentesco }));

// Abre y cierra un formulario de edicion; al guardar bien, se cierra solo
function useEdicion(accion: (previo: EstadoFormulario, datos: FormData) => Promise<EstadoFormulario>) {
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState(async (previo: EstadoFormulario, datos: FormData) => {
    const respuesta = await accion(previo, datos);
    if (respuesta.ok) setAbierto(false);
    return respuesta;
  }, ESTADO_FORMULARIO_INICIAL);
  return { abierto, setAbierto, estado, enviar, enviando };
}

function BotonEditar({ onClick, texto }: { onClick: () => void; texto: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <Pencil className="size-3.5" />
      {texto}
    </button>
  );
}

function Pie({ estado, enviando, cancelar }: { estado: EstadoFormulario; enviando: boolean; cancelar: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="submit" disabled={enviando} className="h-11">
        {enviando ? "Guardando…" : "Guardar"}
      </Button>
      <Button type="button" variant="outline" onClick={cancelar} className="h-11">
        Cancelar
      </Button>
      {estado.mensaje && !estado.ok && <p className="text-sm text-peligro">{estado.mensaje}</p>}
    </div>
  );
}

export function EditarAlumno({ matriculaId, alumno }: { matriculaId: string; alumno: Ficha["alumno"] }) {
  const { abierto, setAbierto, estado, enviar, enviando } = useEdicion(accionEditarAlumno);

  if (!abierto) {
    return (
      <div className="mt-3 space-y-1">
        <BotonEditar onClick={() => setAbierto(true)} texto="Editar datos del alumno" />
        {estado.ok && estado.mensaje && <p className="text-sm text-exito">{estado.mensaje}</p>}
      </div>
    );
  }

  return (
    <form action={enviar} className="mt-4 space-y-4 rounded-lg border border-border bg-background p-4">
      <input type="hidden" name="matricula_id" value={matriculaId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Tipo de documento" nombre="tipo_documento" tipo="select" opciones={TIPOS_DOCUMENTO} valorInicial={alumno.tipo_documento} estado={estado} />
        <Campo etiqueta="Número de documento" nombre="numero_documento" valorInicial={alumno.numero_documento} estado={estado} />
        <Campo etiqueta="Nombres" nombre="nombres" valorInicial={alumno.nombres} estado={estado} />
        <Campo etiqueta="Apellido paterno" nombre="apellido_paterno" valorInicial={alumno.apellido_paterno} estado={estado} />
        <Campo etiqueta="Apellido materno" nombre="apellido_materno" valorInicial={alumno.apellido_materno ?? ""} estado={estado} />
        <Campo etiqueta="Fecha de nacimiento" nombre="fecha_nacimiento" tipo="date" valorInicial={alumno.fecha_nacimiento} estado={estado} />
        <Campo etiqueta="Sexo" nombre="sexo" tipo="select" opciones={OPCIONES_SEXO} valorInicial={alumno.sexo} estado={estado} />
        <Campo etiqueta="Teléfono" nombre="telefono" tipo="tel" valorInicial={alumno.telefono ?? ""} estado={estado} />
        <Campo etiqueta="Código SIAGIE" nombre="codigo_estudiante" valorInicial={alumno.codigo_estudiante ?? ""} estado={estado} />
        <Campo etiqueta="Dirección" nombre="direccion" valorInicial={alumno.direccion ?? ""} estado={estado} />
      </div>
      <Pie estado={estado} enviando={enviando} cancelar={() => setAbierto(false)} />
    </form>
  );
}

export function EditarApoderado({
  matriculaId,
  apoderado,
}: {
  matriculaId: string;
  apoderado: Ficha["apoderados"][number];
}) {
  const { abierto, setAbierto, estado, enviar, enviando } = useEdicion(accionEditarApoderado);

  if (!abierto) {
    return (
      <div className="space-y-1">
        <BotonEditar onClick={() => setAbierto(true)} texto="Editar" />
        {estado.ok && estado.mensaje && <p className="text-sm text-exito">{estado.mensaje}</p>}
      </div>
    );
  }

  return (
    <form action={enviar} className="mt-3 space-y-4 rounded-lg border border-border bg-background p-4">
      <input type="hidden" name="matricula_id" value={matriculaId} />
      <input type="hidden" name="apoderado_id" value={apoderado.id} />
      {apoderado.otros.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Es apoderado(a) de {apoderado.otros.length + 1} alumnos: el cambio de sus datos se verá en todas sus fichas.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Tipo de documento" nombre="apoderado_tipo_documento" tipo="select" opciones={TIPOS_DOCUMENTO} valorInicial={apoderado.tipo_documento} estado={estado} />
        <Campo etiqueta="Número de documento" nombre="apoderado_numero_documento" valorInicial={apoderado.numero_documento} estado={estado} />
        <Campo etiqueta="Nombres" nombre="apoderado_nombres" valorInicial={apoderado.nombres} estado={estado} />
        <Campo etiqueta="Apellidos" nombre="apoderado_apellidos" valorInicial={apoderado.apellidos} estado={estado} />
        <Campo etiqueta="Teléfono" nombre="apoderado_telefono" tipo="tel" valorInicial={apoderado.telefono ?? ""} estado={estado} />
        <Campo etiqueta="Correo" nombre="apoderado_correo" tipo="email" valorInicial={apoderado.correo ?? ""} estado={estado} />
        <Campo etiqueta="Parentesco con este alumno" nombre="parentesco" tipo="select" opciones={OPCIONES_PARENTESCO} valorInicial={apoderado.parentesco} estado={estado} />
      </div>
      <Pie estado={estado} enviando={enviando} cancelar={() => setAbierto(false)} />
    </form>
  );
}