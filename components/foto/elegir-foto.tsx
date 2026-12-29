"use client";

import { Camera, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "./avatar";

const LADO = 400; // la foto se guarda cuadrada, de 400 x 400

// Recorta al centro, achica y convierte a WEBP (~50 KB). De paso se pierden
// los datos ocultos de la foto original (como la ubicacion GPS del celular).
export async function prepararFoto(archivo: File): Promise<File> {
  if (!archivo.type.startsWith("image/")) throw new Error("Elige una imagen (JPG, PNG o WEBP).");
  let imagen: ImageBitmap;
  try {
    imagen = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  } catch {
    throw new Error("No se pudo leer la imagen. Prueba con una foto JPG o PNG.");
  }
  const lado = Math.min(imagen.width, imagen.height);
  const lienzo = document.createElement("canvas");
  lienzo.width = LADO;
  lienzo.height = LADO;
  lienzo.getContext("2d")!.drawImage(imagen, (imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado, 0, 0, LADO, LADO);
  imagen.close();

  const blob = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, "image/webp", 0.85));
  if (!blob) throw new Error("No se pudo preparar la foto.");
  // Algunos navegadores antiguos no saben hacer WEBP y devuelven PNG: tambien sirve
  return new File([blob], blob.type === "image/webp" ? "foto.webp" : "foto.png", { type: blob.type });
}

// Pone un archivo dentro de un <input type="file"> (asi viaja con el formulario)
export function ponerEnInput(input: HTMLInputElement, archivo: File | null) {
  const transferencia = new DataTransfer();
  if (archivo) transferencia.items.add(archivo);
  input.files = transferencia.files;
}

// Para formularios grandes (como la matricula): elegir foto, verla y enviarla junto con lo demas
export function SelectorFoto({ nombre = "foto", nombrePersona }: { nombre?: string; nombrePersona: string }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const elegir = useRef<HTMLInputElement>(null);
  const enviar = useRef<HTMLInputElement>(null);

  // Si el formulario se "limpia" tras un error, la foto elegida se vuelve a poner
  useEffect(() => {
    const formulario = enviar.current?.form;
    if (!formulario) return;
    const reponer = () => setTimeout(() => enviar.current && ponerEnInput(enviar.current, archivo), 0);
    formulario.addEventListener("reset", reponer);
    return () => formulario.removeEventListener("reset", reponer);
  }, [archivo]);

  // Liberar la vista previa anterior
  useEffect(() => () => {
    if (vista) URL.revokeObjectURL(vista);
  }, [vista]);

  async function alElegir(evento: React.ChangeEvent<HTMLInputElement>) {
    const original = evento.target.files?.[0];
    evento.target.value = "";
    if (!original) return;
    try {
      const lista = await prepararFoto(original);
      setError(null);
      setArchivo(lista);
      setVista(URL.createObjectURL(lista));
      if (enviar.current) ponerEnInput(enviar.current, lista);
    } catch (problema) {
      setError((problema as Error).message);
    }
  }

  function quitar() {
    setArchivo(null);
    setVista(null);
    if (enviar.current) ponerEnInput(enviar.current, null);
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar url={vista} nombre={nombrePersona || "?"} clase="size-20 text-xl" />
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => elegir.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-3 text-sm hover:bg-accent"
          >
            <Camera className="size-4" />
            {archivo ? "Cambiar foto" : "Agregar foto"}
          </button>
          {archivo && (
            <button
              type="button"
              onClick={quitar}
              className="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm text-muted-foreground hover:bg-accent"
            >
              <X className="size-4" />
              Quitar
            </button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Opcional. En el celular puedes tomarla con la cámara.</p>
        {error && <p className="text-sm text-peligro">{error}</p>}
      </div>
      {/* El que abre la galeria o la camara (no se envia) */}
      <input ref={elegir} type="file" accept="image/*" onChange={alElegir} className="hidden" />
      {/* El que viaja con el formulario: lleva la foto ya preparada */}
      <input ref={enviar} type="file" name={nombre} className="hidden" tabIndex={-1} aria-hidden />
    </div>
  );
}