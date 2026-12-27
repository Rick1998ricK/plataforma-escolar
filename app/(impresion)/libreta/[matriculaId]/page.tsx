import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { BotonImprimir } from "@/components/boton-imprimir";
import { ConclusionesNotas, CuadroNotas } from "@/components/notas/cuadro-notas";
import { obtenerSesion, tienePermiso } from "@/lib/auth/sesion";
import { obtenerColegioActual } from "@/lib/services/colegios";
import { obtenerLibreta } from "@/lib/services/libreta";
import { formatearFecha, hoyLima } from "@/lib/utils";
import { TIPOS_DOCUMENTO } from "@/lib/validaciones/matriculas";
import { CALIFICATIVOS, SIGNIFICADO_CALIFICATIVO } from "@/lib/validaciones/notas";

export default async function PaginaLibreta({ params }: { params: Promise<{ matriculaId: string }> }) {
  // La ve quien ve matriculas (secretaria, direccion) o coordinacion academica
  const sesion = await obtenerSesion();
  const [veMatriculas, gestionaNotas] = await Promise.all([tienePermiso("matriculas.ver"), tienePermiso("notas.gestionar")]);
  if (!sesion || (!veMatriculas && !gestionaNotas)) redirect("/panel");

  const { matriculaId } = await params;
  if (!z.uuid().safeParse(matriculaId).success) notFound();

  const [libreta, colegio] = await Promise.all([obtenerLibreta(sesion.colegio_id, matriculaId), obtenerColegioActual()]);
  if (!libreta) notFound();

  const { alumno } = libreta;
  const nombre = [alumno.apellido_paterno, alumno.apellido_materno].filter(Boolean).join(" ") + ", " + alumno.nombres;
  const tipoDocumento = TIPOS_DOCUMENTO.find((tipo) => tipo.valor === alumno.tipo_documento)?.texto ?? "Documento";
  const volver = veMatriculas ? `/matriculas/${matriculaId}` : "/notas/consolidado";

  return (
    <div className="mx-auto max-w-[210mm] space-y-4 px-4 print:max-w-none print:px-0">
      {/* Barra de herramientas: no sale en el papel */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={volver} className="inline-flex items-center gap-1 text-sm text-zinc-700 hover:text-zinc-950">
          <ArrowLeft className="size-4" />
          Volver
        </Link>
        <BotonImprimir />
      </div>

      {/* La hoja */}
      <article className="space-y-6 bg-white p-8 shadow-lg print:p-0 print:shadow-none">
        <header className="border-b-2 border-zinc-800 pb-4 text-center">
          <p className="text-lg font-bold uppercase">{colegio?.nombre}</p>
          <h1 className="mt-1 text-base font-semibold">Informe de progreso del estudiante</h1>
          <p className="text-sm text-zinc-600">Año académico {libreta.periodo}</p>
        </header>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
          <dt className="text-zinc-600">Estudiante</dt>
          <dd className="font-semibold">{nombre}</dd>
          <dt className="text-zinc-600">{tipoDocumento}</dt>
          <dd>{alumno.numero_documento}</dd>
          <dt className="text-zinc-600">Nivel / ciclo</dt>
          <dd>{libreta.etapa}</dd>
          <dt className="text-zinc-600">Grado y sección</dt>
          <dd>
            {libreta.grado} {libreta.seccion}
          </dd>
          {alumno.codigo_estudiante && (
            <>
              <dt className="text-zinc-600">Código</dt>
              <dd>{alumno.codigo_estudiante}</dd>
            </>
          )}
        </dl>

        {libreta.cuadro.length === 0 || libreta.periodos.length === 0 ? (
          <p className="text-sm text-zinc-600">Esta etapa todavía no tiene áreas o periodos de evaluación configurados.</p>
        ) : (
          <>
            <CuadroNotas periodos={libreta.periodos} cuadro={libreta.cuadro} variante="hoja" />

            <p className="text-xs text-zinc-600">
              {CALIFICATIVOS.map((letra) => `${letra}: ${SIGNIFICADO_CALIFICATIVO[letra]}`).join(" · ")}
            </p>

            <section className="space-y-2">
              <h2 className="text-sm font-bold uppercase">Conclusiones descriptivas</h2>
              <ConclusionesNotas periodos={libreta.periodos} cuadro={libreta.cuadro} variante="hoja" />
              {libreta.cuadro.every((area) => Object.values(area.celdas).every((celda) => !celda.conclusion)) && (
                <p className="text-sm text-zinc-500">Sin conclusiones registradas.</p>
              )}
            </section>
          </>
        )}

        {/* Firmas */}
        <footer className="grid grid-cols-2 gap-12 pt-16 text-center text-sm break-inside-avoid">
          <div className="border-t border-zinc-800 pt-1">Tutor(a)</div>
          <div className="border-t border-zinc-800 pt-1">Dirección</div>
        </footer>
        <p className="text-right text-xs text-zinc-500">Emitido el {formatearFecha(hoyLima())}</p>
      </article>
    </div>
  );
}