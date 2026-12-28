"use client";

import { useActionState, useState } from "react";
import { Campo } from "@/components/formularios/campo";
import { Casillas } from "@/components/formularios/casillas";
import { Button } from "@/components/ui/button";
import type { UsuarioConRoles } from "@/lib/services/usuarios";
import { cn } from "@/lib/utils";
import { ESTADO_FORMULARIO_INICIAL, type EstadoFormulario } from "@/lib/validaciones/estructura";
import {
  accionCambiarEstadoUsuario,
  accionCrearUsuario,
  accionEliminarUsuario,
  accionGuardarRolesUsuario,
} from "./acciones";

type Opcion = { valor: string; texto: string; ayuda?: string };

function Mensaje({ estado }: { estado: EstadoFormulario }) {
  if (!estado.mensaje) return null;
  return <p className={estado.ok ? "text-sm text-exito" : "text-sm text-peligro"}>{estado.mensaje}</p>;
}

export function FormularioUsuario({ roles }: { roles: Opcion[] }) {
  const [estado, enviar, enviando] = useActionState(accionCrearUsuario, ESTADO_FORMULARIO_INICIAL);

  return (
    // La key cambia tras crear: el formulario se vacia para el siguiente usuario
    <form key={estado.ok ? estado.mensaje : "nuevo"} action={enviar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Correo" nombre="correo" tipo="email" placeholder="docente@colegio.edu.pe" autoComplete="off" estado={estado} />
        <Campo etiqueta="Contraseña temporal" nombre="contrasena" placeholder="Mínimo 8, con letras y números" autoComplete="new-password" estado={estado} />
        <Campo etiqueta="Nombres" nombre="nombres" autoComplete="off" estado={estado} />
        <Campo etiqueta="Apellidos" nombre="apellidos" autoComplete="off" estado={estado} />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Roles</p>
        <Casillas nombre="roles" opciones={roles} marcadas={[]} error={estado.errores.roles?.[0]} columnas="sm:grid-cols-3" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enviando} className="h-11 px-5">
          {enviando ? "Creando…" : "Crear usuario"}
        </Button>
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

export function FilaUsuario({ usuario, roles, esYo }: { usuario: UsuarioConRoles; roles: Opcion[]; esYo: boolean }) {
  const [editando, setEditando] = useState(false);
  const [estadoRoles, guardarRoles, guardando] = useActionState(accionGuardarRolesUsuario, ESTADO_FORMULARIO_INICIAL);
  const [estadoActivo, cambiarActivo, cambiando] = useActionState(accionCambiarEstadoUsuario, ESTADO_FORMULARIO_INICIAL);
  const [estadoEliminar, eliminar, eliminando] = useActionState(accionEliminarUsuario, ESTADO_FORMULARIO_INICIAL);

  function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    const pregunta = usuario.activo
      ? `¿Desactivar a ${usuario.nombres}? No podrá entrar hasta que lo vuelvas a activar.`
      : `¿Activar a ${usuario.nombres}?`;
    if (!window.confirm(pregunta)) evento.preventDefault();
  }

  function confirmarEliminar(evento: React.FormEvent<HTMLFormElement>) {
    const pregunta = `¿Eliminar a ${usuario.nombres} ${usuario.apellidos}? Solo se puede si nunca registró nada en el sistema.`;
    if (!window.confirm(pregunta)) evento.preventDefault();
  }

  return (
    <li className={cn("space-y-3 px-5 py-4", !usuario.activo && "opacity-60")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">
              {usuario.nombres} {usuario.apellidos}
            </p>
            {esYo && <span className="rounded-md bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">Tú</span>}
            {!usuario.activo && (
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Desactivado</span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{usuario.correo}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {usuario.roles.map((rol) => (
              <span key={rol.id} className="rounded-md bg-secondary px-2 py-0.5 text-xs">
                {rol.nombre}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={() => setEditando(!editando)}>
            {editando ? "Cerrar" : "Roles"}
          </Button>
          {!esYo && (
            <form action={cambiarActivo} onSubmit={confirmar}>
              <input type="hidden" name="usuario_id" value={usuario.id} />
              <input type="hidden" name="activo" value={usuario.activo ? "no" : "si"} />
              <Button type="submit" variant="outline" disabled={cambiando} className="h-11">
                {usuario.activo ? "Desactivar" : "Activar"}
              </Button>
            </form>
          )}
          {!esYo && (
            <form action={eliminar} onSubmit={confirmarEliminar}>
              <input type="hidden" name="usuario_id" value={usuario.id} />
              <Button
                type="submit"
                variant="outline"
                disabled={eliminando}
                className="h-11 text-peligro hover:bg-peligro/10 hover:text-peligro"
              >
                {eliminando ? "Eliminando…" : "Eliminar"}
              </Button>
            </form>
          )}
        </div>
      </div>

      <Mensaje estado={estadoActivo} />
      <Mensaje estado={estadoEliminar} />

      {editando && (
        <form action={guardarRoles} className="space-y-3 rounded-lg border border-border bg-background p-4">
          <input type="hidden" name="usuario_id" value={usuario.id} />
          <Casillas
            nombre="roles"
            opciones={roles}
            marcadas={usuario.roles.map((rol) => rol.id)}
            error={estadoRoles.errores.roles?.[0]}
            columnas="sm:grid-cols-3"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={guardando} className="h-11">
              {guardando ? "Guardando…" : "Guardar roles"}
            </Button>
            <Mensaje estado={estadoRoles} />
          </div>
        </form>
      )}
    </li>
  );
}