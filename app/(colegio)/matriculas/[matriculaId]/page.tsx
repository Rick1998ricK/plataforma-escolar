import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirPermiso, tienePermiso } from "@/lib/auth/sesion";
import { listarSeccionesConVacantes, obtenerFicha } from "@/lib/services/matriculas";
import { enlaceDeFoto } from "@/lib/services/fotos";
import { obtenerEstadoCuenta } from "@/lib/services/pagos";
import { calcularEdad, cn, formatearFecha, hoyLima } from "@/lib/utils";
import { TIPOS_DOCUMENTO } from "@/lib/validaciones/matriculas";
import { ESTADOS_MATRICULA } from "../estados";
import { EditarAlumno, EditarApoderado } from "./editar-datos";
import { EstadoCuentaAlumno } from "./estado-cuenta";
import { FotoAlumno } from "./foto-alumno";
import { EliminarMatricula, GestionMatricula, Reincorporar } from "./gestion-matricula";
import { NotasAlumno } from "./notas-alumno";
import { AsistenciaAlumno } from "./asistencia-alumno";

export default async function PaginaFicha({ params }: { params: Promise<{ matriculaId: string }> }) {
  const sesion = await exigirPermiso("matriculas.ver");

  const { matriculaId } = await params;
  if (!z.uuid().safeParse(matriculaId).success) notFound();

  const ficha = await obtenerFicha(sesion.colegio_id, matriculaId);
  if (!ficha) notFound();

  const { alumno } = ficha;
  const nombre = [alumno.nombres, alumno.apellido_paterno, alumno.apellido_materno].filter(Boolean).join(" ");
  const vigente = ficha.estado === "activa" || ficha.estado === "pendiente";
  const puedeGestionar = await tienePermiso("matriculas.gestionar");
  const periodoActivo = ficha.estado_periodo === "activo";
  const modificable = vigente && periodoActivo && puedeGestionar;
  const reincorporable = !vigente && periodoActivo && puedeGestionar;
  const secciones =
    modificable || reincorporable ? await listarSeccionesConVacantes(sesion.colegio_id, ficha.periodo_id) : [];
  const tipoDocumento = TIPOS_DOCUMENTO.find((tipo) => tipo.valor === alumno.tipo_documento)?.texto ?? "Documento";
  const estado = ESTADOS_MATRICULA[ficha.estado];

  // Pagos: cada parte se muestra solo a quien tiene el permiso
  const [puedeVerPagos, puedeCobrar, puedeAnular] = await Promise.all([
    tienePermiso("pagos.ver"),
    tienePermiso("pagos.registrar"),
    tienePermiso("pagos.anular"),
  ]);
  const estadoCuenta = puedeVerPagos ? await obtenerEstadoCuenta(sesion.colegio_id, ficha.id) : null;

  const urlFoto = await enlaceDeFoto(sesion.colegio_id, "alumnos", alumno.id, alumno.foto_en);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-3">
        <Link href="/matriculas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Matrículas
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-4">
            <FotoAlumno alumnoId={alumno.id} nombre={nombre} url={urlFoto} puedeCambiar={puedeGestionar} />
            <div>
              <h1 className="text-2xl font-semibold">{nombre}</h1>
              <p className="text-sm text-muted-foreground">
                {ficha.grado} {ficha.seccion} · {ficha.etapa} · Periodo {ficha.periodo}
              </p>
            </div>
          </div>
          <span className={cn("rounded-md px-2.5 py-1 text-sm font-medium", estado.clase)}>{estado.texto}</span>
        </div>
      </div>

      {!vigente && ficha.fecha_retiro && (
        <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
          {ficha.estado === "trasladada" ? "Trasladado" : "Retirado"} el {formatearFecha(ficha.fecha_retiro)}
          {ficha.motivo_retiro && ` · ${ficha.motivo_retiro}`}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-3 font-semibold">Datos del alumno</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <Dato etiqueta={tipoDocumento} valor={alumno.numero_documento} />
            <Dato
              etiqueta="Nacimiento"
              valor={`${formatearFecha(alumno.fecha_nacimiento)} · ${calcularEdad(alumno.fecha_nacimiento)} años`}
            />
            <Dato etiqueta="Sexo" valor={alumno.sexo === "hombre" ? "Hombre" : "Mujer"} />
            <Dato etiqueta="Teléfono" valor={alumno.telefono} />
            <Dato etiqueta="Dirección" valor={alumno.direccion} />
            <Dato etiqueta="Código SIAGIE" valor={alumno.codigo_estudiante} />
            <Dato etiqueta="Matrícula" valor={formatearFecha(ficha.fecha_matricula)} />
          </dl>
          <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            <Lock className="size-3.5 shrink-0" />
            {alumno.consentimiento_datos_en
              ? `Autorización de datos registrada el ${new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "America/Lima" }).format(alumno.consentimiento_datos_en)}`
              : "Sin autorización de datos registrada"}
          </p>
          {puedeGestionar && <EditarAlumno matriculaId={ficha.id} alumno={alumno} />}
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-3 font-semibold">Apoderados</h2>
          {ficha.apoderados.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin apoderado registrado.</p>
          ) : (
            <ul className="divide-y divide-border">
              {ficha.apoderados.map((apoderado) => (
                <li key={apoderado.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">
                        {apoderado.nombres} {apoderado.apellidos}
                      </p>
                      {apoderado.es_principal && (
                        <span className="rounded-md bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">Principal</span>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {apoderado.parentesco} · Doc. {apoderado.numero_documento}
                  </p>
                  {(apoderado.telefono || apoderado.correo) && (
                    <p className="text-sm text-muted-foreground">
                      {[apoderado.telefono, apoderado.correo].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {/* Hermanos: otros alumnos de este mismo apoderado */}
                  {apoderado.otros.length > 0 && (
                    <div className="mt-2 rounded-md bg-muted/60 px-3 py-2 text-sm">
                      <p className="text-xs text-muted-foreground">También es apoderado(a) de:</p>
                      <ul className="mt-1 space-y-0.5">
                        {apoderado.otros.map((otro) => (
                          <li key={otro.alumno_id}>
                            {otro.matricula_id ? (
                              <Link href={`/matriculas/${otro.matricula_id}`} className="font-medium text-primary hover:underline">
                                {otro.nombres} {otro.apellido_paterno}
                              </Link>
                            ) : (
                              <span className="font-medium">
                                {otro.nombres} {otro.apellido_paterno}
                              </span>
                            )}
                            <span className="text-muted-foreground">
                              {otro.matricula_id
                                ? ` · ${otro.grado} ${otro.seccion}${otro.estado === "activa" || otro.estado === "pendiente" ? "" : ` (${ESTADOS_MATRICULA[otro.estado!].texto.toLowerCase()})`}`
                                : ` · sin matrícula en ${ficha.periodo}`}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {puedeGestionar && <EditarApoderado matriculaId={ficha.id} apoderado={apoderado} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <NotasAlumno colegioId={sesion.colegio_id} matriculaId={ficha.id} />

      <AsistenciaAlumno colegioId={sesion.colegio_id} matriculaId={ficha.id} />

      {estadoCuenta && (
        <EstadoCuentaAlumno estadoCuenta={estadoCuenta} puedeCobrar={puedeCobrar} puedeAnular={puedeAnular} hoy={hoyLima()} />
      )}

      {modificable && (
        <GestionMatricula
          matriculaId={ficha.id}
          seccionActualId={ficha.seccion_id}
          etapaActualId={ficha.etapa_id}
          nombreAlumno={nombre}
          secciones={secciones}
          hoy={hoyLima()}
        />
      )}

      {reincorporable && (
        <Reincorporar matriculaId={ficha.id} etapaActualId={ficha.etapa_id} secciones={secciones} nombreAlumno={nombre} />
      )}

      {puedeGestionar && ficha.estado_periodo !== "cerrado" && <EliminarMatricula matriculaId={ficha.id} nombreAlumno={nombre} />}

      {ficha.historial.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-3 font-semibold">Otras matrículas</h2>
          <ul className="divide-y divide-border text-sm">
            {ficha.historial.map((matricula) => {
              const estadoHistorial = ESTADOS_MATRICULA[matricula.estado];
              return (
                <li key={matricula.id}>
                  <Link href={`/matriculas/${matricula.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-primary">
                    <span>
                      Periodo {matricula.periodo} · {matricula.grado} {matricula.seccion}
                    </span>
                    <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", estadoHistorial.clase)}>
                      {estadoHistorial.texto}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | null }) {
  return (
    <>
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className={valor ? "" : "text-muted-foreground"}>{valor || "—"}</dd>
    </>
  );
}