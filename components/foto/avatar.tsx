import { cn, obtenerIniciales } from "@/lib/utils";

// La foto de una persona, o sus iniciales en un circulo si no tiene
export function Avatar({ url, nombre, clase }: { url: string | null; nombre: string; clase?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 font-semibold text-primary",
        clase,
      )}
    >
      {url ? (
        // Enlace temporal de Supabase Storage: se usa <img> normal (no hace falta optimizarlo, ya mide 400 px)
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Foto de ${nombre}`} className="size-full object-cover" />
      ) : (
        <span aria-hidden>{obtenerIniciales(nombre)}</span>
      )}
    </span>
  );
}