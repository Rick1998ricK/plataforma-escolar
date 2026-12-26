import { Plus, Search, TriangleAlert } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { exigirPermiso, tienePermiso } from "@/lib/auth/sesion";
import { listarMatriculas, listarSeccionesConVacantes, obtenerPeriodoActivo } from "@/lib/services/matriculas";
import { cn, formatearFecha } from "@/lib/utils";
import { ESTADOS_MATRICULA } from "./estados";

export default async function PaginaMatriculas({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sesion = await exigirPermiso("matriculas.ver");
  const puedeMatricular = await tienePermiso("matriculas.gestionar");
  const periodo = await obtenerPeriodoActivo(sesion.colegio_id);
  const { q = "" } = await searchParams;

  const [lista, secciones] = periodo
    ? await Promise.all([
        listarMatriculas(sesion.colegio_id, periodo.id, q),
        listarSeccionesConVacantes(sesion.colegio_id, periodo.id),
      ])
    : [[], []];

  const vacantes = secciones.reduce((suma, seccion) => suma + seccion.vacantes, 0);
  const ocupadas = secciones.reduce((suma, seccion) => suma + seccion.ocupadas, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Matrículas</h1>
          <p className="text-sm text-muted-foreground">
            {periodo ? `Periodo ${periodo.nombre}` : "No hay un periodo activo"}
          </p>
        </div>
        {periodo && puedeMatricular && (
          <Link
            href="/matriculas/nueva"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground"
          >
            <Plus className="size-4" />
            Nueva matrícula
          </Link>
        )}
      </div>

      {!periodo ? (
        <p className="flex items-center gap-2 rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
          <TriangleAlert className="size-4 shrink-0" />
          Activa un periodo en Estructura para empezar a matricular.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Indicador titulo="Matriculados" valor={ocupadas} />
            <Indicador titulo="Vacantes" valor={vacantes} />
            <Indicador titulo="Libres" valor={Math.max(vacantes - ocupadas, 0)} />
          </div>

          <Form action="/matriculas" className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Buscar por nombre, apellido o documento" className="h-11 w-full pl-9" />
          </Form>

          {lista.length === 0 ? (
            <section className="rounded-xl border border-dashed border-border p-8 text-center">
              <h2 className="font-semibold">{q ? "Sin resultados" : "Todavía no hay matriculados"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {q ? "Prueba con otro nombre o documento." : "Las matrículas que registres aparecerán aquí."}
              </p>
            </section>
          ) : (
            <>
              {/* Computadora: tabla */}
              <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
                <table className="w-full text-sm">
                  <thead className="border-b border-border text-left text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Alumno</th>
                      <th className="px-4 py-3 font-medium">Documento</th>
                      <th className="px-4 py-3 font-medium">Grado y sección</th>
                      <th className="px-4 py-3 font-medium">Fecha</th>
                      <th className="px-4 py-3 font-medium">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {lista.map((fila) => (
                      <tr key={fila.id} className="hover:bg-accent/50">
                        <td className="px-4 py-3 font-medium">
                          <Link href={`/matriculas/${fila.id}`} className="hover:text-primary hover:underline">
                            {nombreCompleto(fila)}
                          </Link>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">{fila.documento}</td>
                        <td className="px-4 py-3">
                          {fila.grado} {fila.seccion}
                          <span className="block text-xs text-muted-foreground">{fila.etapa}</span>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">{formatearFecha(fila.fecha)}</td>
                        <td className="px-4 py-3">
                          <Etiqueta estado={fila.estado} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Celular: tarjetas */}
              <ul className="space-y-2 md:hidden">
                {lista.map((fila) => (
                  <li key={fila.id}>
                    <Link href={`/matriculas/${fila.id}`} className="block rounded-xl border border-border bg-card p-4 active:bg-accent">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-medium">{nombreCompleto(fila)}</p>
                        <Etiqueta estado={fila.estado} />
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {fila.grado} {fila.seccion} · {fila.etapa}
                      </p>
                      <p className="text-xs tabular-nums text-muted-foreground">Doc. {fila.documento}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

function nombreCompleto(fila: { apellido_paterno: string; apellido_materno: string | null; nombres: string }) {
  return `${[fila.apellido_paterno, fila.apellido_materno].filter(Boolean).join(" ")}, ${fila.nombres}`;
}

function Indicador({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}

function Etiqueta({ estado }: { estado: keyof typeof ESTADOS_MATRICULA }) {
  const datos = ESTADOS_MATRICULA[estado];
  return <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-xs font-medium", datos.clase)}>{datos.texto}</span>;
}