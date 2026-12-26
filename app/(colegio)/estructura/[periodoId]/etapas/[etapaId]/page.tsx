import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirPermiso, tienePermiso } from "@/lib/auth/sesion";
import {
  listarAreas,
  listarAsignaciones,
  listarDocentes,
  listarPeriodosEvaluacion,
  obtenerEtapa,
} from "@/lib/services/academico";
import { formatearFecha } from "@/lib/utils";
import { SeccionAreas, SeccionAsignaciones, SeccionPeriodos } from "./formularios-academico";

type Parametros = { params: Promise<{ periodoId: string; etapaId: string }> };

export default async function PaginaEtapaAcademica({ params }: Parametros) {
  const sesion = await exigirPermiso("estructura.configurar");

  const { periodoId, etapaId } = await params;
  if (!z.uuid().safeParse(etapaId).success) notFound();

  const etapa = await obtenerEtapa(sesion.colegio_id, etapaId);
  // La etapa debe existir, ser de este colegio y de este periodo
  if (!etapa || etapa.periodo_id !== periodoId) notFound();

  const [periodos, areas, docentes, asignadas, puedeCerrar, puedeReabrir] = await Promise.all([
    listarPeriodosEvaluacion(sesion.colegio_id, etapa.id),
    listarAreas(sesion.colegio_id, etapa.id),
    listarDocentes(sesion.colegio_id),
    listarAsignaciones(sesion.colegio_id, etapa.id),
    tienePermiso("notas.gestionar"),
    tienePermiso("notas.reabrir_periodo"),
  ]);
  const editable = etapa.periodo_estado !== "cerrado";
  const textoFechas = Object.fromEntries(
    periodos.map((periodo) => [periodo.id, `${formatearFecha(periodo.fecha_inicio)} – ${formatearFecha(periodo.fecha_fin)}`]),
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-3">
        <Link
          href={`/estructura/${etapa.periodo_id}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Periodo {etapa.periodo}
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">{etapa.nombre} · Áreas y evaluación</h1>
          <p className="text-sm text-muted-foreground">
            {etapa.modalidad.toUpperCase()} · Periodo {etapa.periodo} ({formatearFecha(etapa.periodo_inicio)} –{" "}
            {formatearFecha(etapa.periodo_fin)})
          </p>
        </div>
      </div>

      {!editable && (
        <p className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" />
          Este periodo está cerrado. Se muestra como historial y no se puede modificar.
        </p>
      )}

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">1. Periodos de evaluación</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Bimestres, trimestres o los periodos que use esta etapa. Al cerrar uno, sus notas ya no se pueden modificar.
        </p>
        <SeccionPeriodos
          etapaId={etapa.id}
          periodos={periodos}
          editable={editable}
          puedeCerrar={puedeCerrar}
          puedeReabrir={puedeReabrir}
          textoFechas={textoFechas}
        />
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">2. Áreas</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Las sugeridas son un punto de partida según el CNEB: revísalas con el programa curricular vigente y ajústalas.
        </p>
        <SeccionAreas etapaId={etapa.id} areas={areas} editable={editable} />
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">3. Docentes por área y sección</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Cada docente solo podrá registrar notas en lo que tenga asignado aquí.
        </p>
        {areas.length === 0 || etapa.secciones.length === 0 ? (
          <p className="text-sm text-muted-foreground">Primero agrega áreas y, en la estructura, secciones a esta etapa.</p>
        ) : docentes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay docentes todavía. En Usuarios, crea personas con un rol que tenga el permiso &quot;Registrar notas de sus
            cursos asignados&quot;.
          </p>
        ) : (
          <SeccionAsignaciones
            etapaId={etapa.id}
            areas={areas}
            secciones={etapa.secciones}
            docentes={docentes}
            asignadas={asignadas}
            editable={editable}
          />
        )}
      </section>
    </div>
  );
}