import { ArrowLeft, Search, TriangleAlert } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { exigirPermiso } from "@/lib/auth/sesion";
import { buscarAlumnoPorDocumento, listarSeccionesConVacantes, obtenerPeriodoActivo } from "@/lib/services/matriculas";
import { esquemaDocumento, TIPOS_DOCUMENTO } from "@/lib/validaciones/matriculas";
import { FormularioMatricula } from "./formulario-matricula";

export default async function PaginaNuevaMatricula({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; documento?: string }>;
}) {
  const sesion = await exigirPermiso("matriculas.gestionar");
  const periodo = await obtenerPeriodoActivo(sesion.colegio_id);
  const { tipo = "dni", documento = "" } = await searchParams;

  // Paso 1: validar el documento buscado (si se busco algo)
  const busqueda = documento ? esquemaDocumento.safeParse({ tipo_documento: tipo, numero_documento: documento }) : null;
  const errorDocumento = busqueda && !busqueda.success ? busqueda.error.issues[0]?.message : null;

  // Paso 2: si el documento es valido, buscar al alumno
  const alumno =
    periodo && busqueda?.success
      ? await buscarAlumnoPorDocumento(sesion.colegio_id, periodo.id, busqueda.data.tipo_documento, busqueda.data.numero_documento)
      : null;
  const secciones = periodo && busqueda?.success ? await listarSeccionesConVacantes(sesion.colegio_id, periodo.id) : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-3">
        <Link href="/matriculas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Matrículas
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">Nueva matrícula</h1>
          <p className="text-sm text-muted-foreground">
            {periodo ? `Periodo ${periodo.nombre}` : "No hay un periodo activo"}
          </p>
        </div>
      </div>

      {!periodo ? (
        <p className="flex items-center gap-2 rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
          <TriangleAlert className="size-4 shrink-0" />
          Para matricular, primero activa un periodo en Estructura.
        </p>
      ) : (
        <>
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-1 font-semibold">1. Busca al alumno</h2>
            <p className="mb-4 text-sm text-muted-foreground">Si ya estudió aquí, se usan sus datos guardados.</p>
            <Form action="/matriculas/nueva" className="flex flex-wrap items-end gap-3">
              <div className="w-48 space-y-1.5">
                <Label htmlFor="tipo">Documento</Label>
                <select
                  id="tipo"
                  name="tipo"
                  defaultValue={tipo}
                  className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
                >
                  {TIPOS_DOCUMENTO.map((opcion) => (
                    <option key={opcion.valor} value={opcion.valor}>
                      {opcion.texto}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor="documento">Número</Label>
                <Input id="documento" name="documento" defaultValue={documento} placeholder="71234567" autoComplete="off" className="h-11" />
              </div>
              <Button type="submit" variant="outline" className="h-11 gap-2">
                <Search className="size-4" />
                Buscar
              </Button>
            </Form>
            {errorDocumento && <p className="mt-2 text-sm text-peligro">{errorDocumento}</p>}
          </section>

          {busqueda?.success && alumno?.matriculaVigente && (
            <p className="rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
              {alumno.nombres} {alumno.apellido_paterno} ya está matriculado en {alumno.matriculaVigente.grado}{" "}
              {alumno.matriculaVigente.seccion} en este periodo.
            </p>
          )}

          {busqueda?.success && !alumno?.matriculaVigente && (
            secciones.length === 0 ? (
              <p className="rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
                El periodo activo todavía no tiene secciones. Créalas en Estructura.
              </p>
            ) : (
              <FormularioMatricula
                key={`${busqueda.data.tipo_documento}-${busqueda.data.numero_documento}`}
                tipoDocumento={busqueda.data.tipo_documento}
                numeroDocumento={busqueda.data.numero_documento}
                alumnoExistente={
                  alumno ? [alumno.nombres, alumno.apellido_paterno, alumno.apellido_materno].filter(Boolean).join(" ") : null
                }
                secciones={secciones}
              />
            )
          )}
        </>
      )}
    </div>
  );
}