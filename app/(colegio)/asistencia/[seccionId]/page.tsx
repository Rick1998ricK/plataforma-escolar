import { ArrowLeft, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirPermiso } from "@/lib/auth/sesion";
import { listarAsistenciaDelDia, motivoFechaNoEditable, obtenerSeccionAsistencia } from "@/lib/services/asistencia";
import { cn, hoyLima } from "@/lib/utils";
import { ESTADOS_ASISTENCIA } from "@/lib/validaciones/asistencia";
import { fechaLarga, sumarDias } from "../fechas";
import { RegistroAsistencia } from "./registro-asistencia";

type Parametros = {
  params: Promise<{ seccionId: string }>;
  searchParams: Promise<{ fecha?: string }>;
};

export default async function PaginaAsistenciaSeccion({ params, searchParams }: Parametros) {
  const sesion = await exigirPermiso("asistencia.registrar");

  const { seccionId } = await params;
  if (!z.uuid().safeParse(seccionId).success) notFound();
  const seccion = await obtenerSeccionAsistencia(sesion.colegio_id, seccionId);
  if (!seccion) notFound();

  // La fecha viene en la direccion (?fecha=2027-03-15); si no, hoy
  const hoy = hoyLima();
  const { fecha: pedida } = await searchParams;
  const fecha = pedida && z.iso.date().safeParse(pedida).success ? pedida : hoy;

  const alumnos = await listarAsistenciaDelDia(sesion.colegio_id, seccionId, fecha);
  const motivo = motivoFechaNoEditable(seccion, fecha);
  const yaRegistrada = alumnos.some((alumno) => alumno.estado);
  const ruta = `/asistencia/${seccionId}`;

  // Conteo del dia (solo si ya se paso lista)
  const conteo = ESTADOS_ASISTENCIA.map((e) => ({ ...e, total: alumnos.filter((a) => a.estado === e.valor).length }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-3">
        <Link href="/asistencia" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Asistencia
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">
            {seccion.grado} {seccion.seccion}
          </h1>
          <p className="text-sm text-muted-foreground">{seccion.etapa}</p>
        </div>
      </div>

      {/* Cambiar de dia: flechas y calendario (funciona sin JavaScript) */}
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`${ruta}?fecha=${sumarDias(fecha, -1)}`} aria-label="Día anterior" className="inline-flex size-10 items-center justify-center rounded-lg border border-border hover:bg-accent">
          <ChevronLeft className="size-4" />
        </Link>
        <p className="min-w-0 flex-1 text-center font-medium first-letter:uppercase sm:flex-none sm:px-2">{fechaLarga(fecha)}</p>
        {fecha < hoy ? (
          <Link href={`${ruta}?fecha=${sumarDias(fecha, 1)}`} aria-label="Día siguiente" className="inline-flex size-10 items-center justify-center rounded-lg border border-border hover:bg-accent">
            <ChevronRight className="size-4" />
          </Link>
        ) : (
          <span className="inline-flex size-10 items-center justify-center rounded-lg border border-border opacity-40">
            <ChevronRight className="size-4" />
          </span>
        )}
        <form method="get" className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <input
            type="date"
            name="fecha"
            defaultValue={fecha}
            max={hoy}
            aria-label="Elegir fecha"
            className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-base"
          />
          <button type="submit" className="h-10 rounded-lg border border-border px-4 text-sm hover:bg-accent">
            Ver
          </button>
        </form>
      </div>

      {motivo ? (
        <p className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" />
          {motivo}
        </p>
      ) : (
        !yaRegistrada &&
        alumnos.length > 0 && (
          <p className="rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
            Aún no se pasó lista este día. Todos aparecen como Presente: marca las tardanzas y faltas, y pulsa Guardar.
          </p>
        )
      )}

      {yaRegistrada && (
        <div className="flex flex-wrap gap-2">
          {conteo.map((e) => (
            <span key={e.valor} className={cn("rounded-md bg-muted px-2.5 py-1 text-sm", e.total === 0 && "text-muted-foreground")}>
              {e.texto}: <span className="font-semibold">{e.total}</span>
            </span>
          ))}
        </div>
      )}

      {alumnos.length === 0 ? (
        <section className="rounded-xl border border-dashed border-border p-8 text-center">
          <h2 className="font-semibold">No hay alumnos matriculados en esta sección para este día</h2>
        </section>
      ) : (
        <RegistroAsistencia key={fecha} seccionId={seccionId} fecha={fecha} alumnos={alumnos} editable={!motivo} />
      )}
    </div>
  );
}