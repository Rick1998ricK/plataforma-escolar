"use client";

import { Camera, Trash2 } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { Avatar } from "@/components/foto/avatar";
import { ponerEnInput, prepararFoto } from "@/components/foto/elegir-foto";
import { ESTADO_FORMULARIO_INICIAL } from "@/lib/validaciones/estructura";
import { accionFotoAlumno } from "./acciones";

type Props = { alumnoId: string; nombre: string; url: string | null; puedeCambiar: boolean };

// La foto en la ficha: al elegir una, se sube de inmediato (sin boton "Guardar")
export function FotoAlumno({ alumnoId, nombre, url, puedeCambiar }: Props) {
  const [estado, enviar, enviando] = useActionState(accionFotoAlumno, ESTADO_FORMULARIO_INICIAL);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const operacion = useRef<HTMLInputElement>(null);

  async function alElegir(evento: React.ChangeEvent<HTMLInputElement>) {
    const original = evento.target.files?.[0];
    evento.target.value = "";
    if (!original || !archivo.current || !operacion.current) return;
    try {
      ponerEnInput(archivo.current, await prepararFoto(original));
      setErrorLocal(null);
      operacion.current.value = "guardar";
      formulario.current?.requestSubmit();
    } catch (problema) {
      setErrorLocal((problema as Error).message);
    }
  }

  function quitar() {
    if (!operacion.current || !window.confirm(`¿Quitar la foto de ${nombre}?`)) return;
    operacion.current.value = "quitar";
    formulario.current?.requestSubmit();
  }

  const mensaje = errorLocal ?? (estado.ok ? null : estado.mensaje);

  return (
    <div className="flex flex-col items-center gap-2">
      <Avatar url={url} nombre={nombre} clase={`size-24 text-2xl ${enviando ? "opacity-50" : ""}`} />
      {puedeCambiar && (
        <form ref={formulario} action={enviar} className="flex gap-1">
          <input type="hidden" name="alumno_id" value={alumnoId} />
          <input ref={operacion} type="hidden" name="operacion" defaultValue="guardar" />
          <input ref={archivo} type="file" name="foto" className="hidden" tabIndex={-1} aria-hidden />
          <label
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-disabled={enviando}
          >
            <Camera className="size-3.5" />
            {enviando ? "Subiendo…" : url ? "Cambiar" : "Agregar foto"}
            <input type="file" accept="image/*" onChange={alElegir} disabled={enviando} className="hidden" />
          </label>
          {url && (
            <button
              type="button"
              onClick={quitar}
              disabled={enviando}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-peligro/15 hover:text-peligro"
              aria-label="Quitar foto"
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </form>
      )}
      {mensaje && <p className="max-w-48 text-center text-xs text-peligro">{mensaje}</p>}
    </div>
  );
}