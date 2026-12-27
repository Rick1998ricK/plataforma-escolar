import { Printer } from "lucide-react";
import Link from "next/link";
import { ConclusionesNotas, CuadroNotas } from "@/components/notas/cuadro-notas";
import { obtenerLibreta } from "@/lib/services/libreta";

// Seccion "Notas" de la ficha: el cuadro del alumno y el enlace a la libreta para imprimir
export async function NotasAlumno({ colegioId, matriculaId }: { colegioId: string; matriculaId: string }) {
  const libreta = await obtenerLibreta(colegioId, matriculaId);
  if (!libreta) return null;

  const sinEstructura = libreta.periodos.length === 0 || libreta.cuadro.length === 0;

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Notas</h2>
        {!sinEstructura && (
          <Link
            href={`/libreta/${matriculaId}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-accent"
          >
            <Printer className="size-4" />
            Libreta para imprimir
          </Link>
        )}
      </div>

      {sinEstructura ? (
        <p className="text-sm text-muted-foreground">
          La etapa {libreta.etapa} todavía no tiene áreas o periodos de evaluación configurados.
        </p>
      ) : (
        <div className="space-y-4">
          <CuadroNotas periodos={libreta.periodos} cuadro={libreta.cuadro} variante="panel" />
          <ConclusionesNotas periodos={libreta.periodos} cuadro={libreta.cuadro} variante="panel" />
        </div>
      )}
    </section>
  );
}