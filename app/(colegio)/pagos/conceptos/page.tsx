import { ArrowLeft, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { exigirPermiso } from "@/lib/auth/sesion";
import { contarMatriculados, obtenerPeriodoActivo } from "@/lib/services/matriculas";
import { listarConceptos, listarEtapasDelPeriodo } from "@/lib/services/pagos";
import { BotonGenerarCuotas, FormularioConcepto, FormularioPensiones } from "./formularios-conceptos";
import { ListaConceptos } from "./lista-conceptos";

export default async function PaginaConceptos() {
  const sesion = await exigirPermiso("pagos.configurar");
  const periodo = await obtenerPeriodoActivo(sesion.colegio_id);

  if (!periodo) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <h1 className="text-2xl font-semibold">Conceptos de pago</h1>
        <p className="flex items-center gap-2 rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
          <TriangleAlert className="size-4 shrink-0" />
          Activa un periodo en Estructura para configurar sus pagos.
        </p>
      </div>
    );
  }

  const [conceptos, etapas, matriculados] = await Promise.all([
    listarConceptos(sesion.colegio_id, periodo.id),
    listarEtapasDelPeriodo(sesion.colegio_id, periodo.id),
    contarMatriculados(sesion.colegio_id, periodo.id),
  ]);
  const opcionesEtapa = [
    { valor: "todas", texto: "Todas las etapas" },
    ...etapas.map((etapa) => ({ valor: etapa.id, texto: etapa.nombre })),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-3">
        <Link href="/pagos" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Pagos
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">Conceptos de pago</h1>
          <p className="text-sm text-muted-foreground">Lo que se cobra en el periodo {periodo.nombre}.</p>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Pensiones mensuales</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Crea una pensión por cada mes. Si el mes no tiene ese día, vence el último día del mes.
        </p>
        <FormularioPensiones periodoId={periodo.id} etapas={opcionesEtapa} />
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Otro concepto</h2>
        <p className="mb-4 text-sm text-muted-foreground">Matrícula, APAFA, materiales, uniforme…</p>
        <FormularioConcepto periodoId={periodo.id} etapas={opcionesEtapa} />
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <h2 className="border-b border-border px-5 py-4 font-semibold">
          Conceptos del periodo <span className="text-muted-foreground">({conceptos.length})</span>
        </h2>
        {conceptos.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Todavía no hay conceptos. Empieza con las pensiones.</p>
        ) : (
          <ListaConceptos conceptos={conceptos} etapas={etapas} />
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Generar cuotas</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Crea las deudas de los {matriculados} matriculados según los conceptos de su etapa. Las cuotas que ya existen
          no se duplican, así que puedes usarlo cada vez que agregues un concepto. Los alumnos que se matriculen
          después reciben sus cuotas automáticamente.
        </p>
        <BotonGenerarCuotas periodoId={periodo.id} />
      </section>
    </div>
  );
}