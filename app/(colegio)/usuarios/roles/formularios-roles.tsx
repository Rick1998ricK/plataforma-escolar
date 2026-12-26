"use client";

import { Trash2 } from "lucide-react";
import { useActionState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Casillas } from "@/components/formularios/casillas";
import { Button } from "@/components/ui/button";
import { PERMISOS } from "@/lib/auth/permisos";
import type { RolConPermisos } from "@/lib/services/usuarios";
import { ESTADO_FORMULARIO_INICIAL, type EstadoFormulario } from "@/lib/validaciones/estructura";
import { GRUPOS_PERMISOS } from "@/lib/validaciones/usuarios";
import { accionCrearRol, accionEliminarRol, accionGuardarPermisos } from "./acciones";

function Mensaje({ estado }: { estado: EstadoFormulario }) {
  if (!estado.mensaje) return null;
  return <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>;
}

export function FormularioRol() {
  const [estado, enviar, enviando] = useActionState(accionCrearRol, ESTADO_FORMULARIO_INICIAL);

  return (
    <form key={estado.ok ? estado.mensaje : "nuevo"} action={enviar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <Campo etiqueta="Nombre" nombre="nombre" placeholder="Secretaría" estado={estado} />
        <Campo etiqueta="Descripción (opcional)" nombre="descripcion" placeholder="Matrículas y cobros" estado={estado} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enviando} className="h-11 px-5">
          {enviando ? "Creando…" : "Crear rol"}
        </Button>
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

export function TarjetaRol({ rol }: { rol: RolConPermisos }) {
  const [estado, guardar, guardando] = useActionState(accionGuardarPermisos, ESTADO_FORMULARIO_INICIAL);
  const [estadoEliminar, eliminar, eliminando] = useActionState(accionEliminarRol, ESTADO_FORMULARIO_INICIAL);

  function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    if (!window.confirm(`¿Eliminar el rol "${rol.nombre}"?`)) evento.preventDefault();
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold">{rol.nombre}</h2>
          <p className="text-sm text-muted-foreground">
            {rol.descripcion ? `${rol.descripcion} · ` : ""}
            {rol.usuarios} {rol.usuarios === 1 ? "usuario" : "usuarios"}
          </p>
        </div>
        {rol.usuarios === 0 && (
          <form action={eliminar} onSubmit={confirmar} className="flex flex-col items-end">
            <input type="hidden" name="rol_id" value={rol.id} />
            <button
              type="submit"
              disabled={eliminando}
              className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-peligro/15 hover:text-peligro disabled:opacity-50"
              aria-label={`Eliminar el rol ${rol.nombre}`}
            >
              <Trash2 className="size-4" />
            </button>
            <Mensaje estado={estadoEliminar} />
          </form>
        )}
      </header>

      <form action={guardar} className="space-y-5 p-5">
        <input type="hidden" name="rol_id" value={rol.id} />
        {GRUPOS_PERMISOS.map(({ grupo, permisos }) => (
          <fieldset key={grupo} className="space-y-2">
            <legend className="text-sm font-medium">{grupo}</legend>
            <Casillas
              nombre="permisos"
              opciones={permisos.map((permiso) => ({ valor: permiso, texto: PERMISOS[permiso] }))}
              marcadas={rol.permisos}
            />
          </fieldset>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={guardando} className="h-11 px-5">
            {guardando ? "Guardando…" : "Guardar permisos"}
          </Button>
          <Mensaje estado={estado} />
        </div>
      </form>
    </section>
  );
}