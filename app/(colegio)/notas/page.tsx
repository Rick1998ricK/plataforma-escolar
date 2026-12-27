import { ChevronRight, Table2 } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerSesion, tienePermiso } from "@/lib/auth/sesion";
import { listarCursos, type Curso } from "@/lib/services/notas";

export default async function PaginaNotas() {
  const sesion = await obtenerSesion();
  const [registra, gestiona] = await Promise.all([tienePermiso("notas.registrar"), tienePermiso("notas.gestionar")]);
  if (!sesion || (!registra && !gestiona)) redirect("/panel");

  const cursos = await listarCursos(sesion.colegio_id, sesion.usuario_id, gestiona);

  // Agrupar por seccion: "Primaria · 1.er grado A"
  const grupos = new Map<string, Curso[]>();
  for (const curso of cursos) {
    const clave = `${curso.etapa} · ${curso.grado} ${curso.seccion}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), curso]);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Notas</h1>
          <p className="text-sm text-muted-foreground">
            {gestiona ? "Todos los cursos del periodo activo." : "Tus cursos asignados en el periodo activo."}
          </p>
        </div>
        {gestiona && (
          <Link
            href="/notas/consolidado"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-accent"
          >
            <Table2 className="size-4" />
            Consolidado por sección
          </Link>
        )}
      </div>

      {cursos.length === 0 ? (
        <section className="rounded-xl border border-dashed border-border p-8 text-center">
          <h2 className="font-semibold">{gestiona ? "Todavía no hay cursos" : "No tienes cursos asignados"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {gestiona
              ? "Crea las áreas de cada etapa en Estructura → Áreas y evaluación."
              : "Pide a la dirección que te asigne tus áreas y secciones."}
          </p>
        </section>
      ) : (
        [...grupos.entries()].map(([grupo, lista]) => (
          <section key={grupo} className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              {grupo} <span className="font-normal">· {lista[0].alumnos} alumnos</span>
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {lista.map((curso) => (
                <Link
                  key={`${curso.area_id}-${curso.seccion_id}`}
                  href={`/notas/${curso.area_id}/${curso.seccion_id}`}
                  className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 hover:border-primary"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{curso.area}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}