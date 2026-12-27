import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { obtenerSesion, tienePermiso } from "@/lib/auth/sesion";
import { listarAlumnosConNotas, obtenerCurso, periodoSugerido, puedeRegistrarEn } from "@/lib/services/notas";
import { cn } from "@/lib/utils";
import { RegistroNotas } from "./registro-notas";

type Parametros = {
  params: Promise<{ areaId: string; seccionId: string }>;
  searchParams: Promise<{ periodo?: string }>;
};

export default async function PaginaRegistroNotas({ params, searchParams }: Parametros) {
  const sesion = await obtenerSesion();
  const [registra, gestiona] = await Promise.all([tienePermiso("notas.registrar"), tienePermiso("notas.gestionar")]);
  if (!sesion || (!registra && !gestiona)) redirect("/panel");

  const { areaId, seccionId } = await params;
  if (!z.uuid().safeParse(areaId).success || !z.uuid().safeParse(seccionId).success) notFound();

  const curso = await obtenerCurso(sesion.colegio_id, areaId, seccionId);
  // Si no existe, o si el docente no lo tiene asignado, para el es como si no existiera
  if (!curso || !(await puedeRegistrarEn(sesion.usuario_id, areaId, seccionId, gestiona))) notFound();

  const { periodo: pedido } = await searchParams;
  const periodo = curso.periodos.find((p) => p.id === pedido) ?? periodoSugerido(curso.periodos);
  const alumnos = periodo ? await listarAlumnosConNotas(sesion.colegio_id, seccionId, areaId, periodo.id) : [];
  const editable = periodo?.estado === "abierto" && curso.periodo_estado !== "cerrado";
  const conNota = alumnos.filter((alumno) => alumno.calificativo).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-3">
        <Link href="/notas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Notas
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">{curso.area}</h1>
          <p className="text-sm text-muted-foreground">
            {curso.etapa} · {curso.grado} {curso.seccion}
            {curso.docentes.length > 0 &&
              ` · ${curso.docentes.map((docente) => `${docente.nombres} ${docente.apellidos}`).join(", ")}`}
          </p>
        </div>
      </div>

      {curso.periodos.length === 0 ? (
        <p className="rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
          Esta etapa todavía no tiene periodos de evaluación. Créalos en Estructura → Áreas y evaluación.
        </p>
      ) : (
        <>
          {/* Pestañas de periodos: son enlaces, asi la direccion recuerda el periodo elegido */}
          <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Periodos de evaluación">
            {curso.periodos.map((p) => (
              <Link
                key={p.id}
                href={`/notas/${areaId}/${seccionId}?periodo=${p.id}`}
                aria-current={p.id === periodo?.id ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm",
                  p.id === periodo?.id
                    ? "border-primary bg-primary/15 font-medium text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {p.estado === "cerrado" && <Lock className="size-3.5" />}
                {p.nombre}
              </Link>
            ))}
          </nav>

          {!editable && (
            <p className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
              <Lock className="size-4 shrink-0" />
              Este periodo está cerrado: las notas se muestran pero no se pueden modificar.
            </p>
          )}

          {alumnos.length === 0 ? (
            <section className="rounded-xl border border-dashed border-border p-8 text-center">
              <h2 className="font-semibold">Esta sección no tiene alumnos matriculados</h2>
            </section>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {conNota} de {alumnos.length} alumnos con nota en {periodo?.nombre}
              </p>
              <RegistroNotas
                key={periodo!.id}
                areaId={areaId}
                seccionId={seccionId}
                periodoId={periodo!.id}
                alumnos={alumnos}
                editable={editable}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}