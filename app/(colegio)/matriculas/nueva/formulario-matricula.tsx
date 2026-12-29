"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { SelectorFoto } from "@/components/foto/elegir-foto";
import { Campo } from "@/components/formularios/campo";
import { Button } from "@/components/ui/button";
import type { SeccionConVacantes } from "@/lib/services/matriculas";
import { cn } from "@/lib/utils";
import { ESTADO_FORMULARIO_INICIAL } from "@/lib/validaciones/estructura";
import { PARENTESCOS, TIPOS_DOCUMENTO } from "@/lib/validaciones/matriculas";
import { accionMatricular } from "./acciones";

type Props = {
  tipoDocumento: string;
  numeroDocumento: string;
  alumnoExistente: string | null; // nombre completo, o null si es nuevo
  secciones: SeccionConVacantes[];
};

const OPCIONES_SEXO = [
  { valor: "hombre", texto: "Hombre" },
  { valor: "mujer", texto: "Mujer" },
];

export function FormularioMatricula({ tipoDocumento, numeroDocumento, alumnoExistente, secciones }: Props) {
  const [estado, enviar, enviando] = useActionState(accionMatricular, ESTADO_FORMULARIO_INICIAL);

  if (estado.ok) {
    return (
      <section className="space-y-4 rounded-xl border border-exito/40 bg-card p-6 text-center">
        <CircleCheck className="mx-auto size-10 text-exito" />
        <div>
          <h2 className="text-lg font-semibold">Matrícula registrada</h2>
          <p className="text-sm text-muted-foreground">{estado.mensaje}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/matriculas/nueva" className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground">
            Nueva matrícula
          </Link>
          <Link href="/matriculas" className="inline-flex h-11 items-center rounded-md border border-border px-5 text-sm font-medium">
            Ver matriculados
          </Link>
        </div>
      </section>
    );
  }

  // Agrupar las secciones por "Etapa · Grado" para el selector
  const grupos = new Map<string, SeccionConVacantes[]>();
  for (const seccion of secciones) {
    const clave = `${seccion.etapa} · ${seccion.grado}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), seccion]);
  }
  const errorSeccion = estado.errores.seccion_id?.[0];
  const errorConsentimiento = estado.errores.consentimiento?.[0];

  return (
    <form action={enviar} className="space-y-6">
      <input type="hidden" name="tipo_documento" value={tipoDocumento} />
      <input type="hidden" name="numero_documento" value={numeroDocumento} />
      <input type="hidden" name="alumno_nuevo" value={alumnoExistente ? "no" : "si"} />

      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Alumno</h2>
        <SelectorFoto nombrePersona={alumnoExistente ?? "?"} />
        {alumnoExistente ? (
          <p className="text-sm">
            <span className="font-medium">{alumnoExistente}</span>
            <span className="text-muted-foreground"> · ya registrado en el colegio</span>
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo etiqueta="Nombres" nombre="nombres" estado={estado} autoComplete="off" />
            <Campo etiqueta="Apellido paterno" nombre="apellido_paterno" estado={estado} autoComplete="off" />
            <Campo etiqueta="Apellido materno" nombre="apellido_materno" estado={estado} autoComplete="off" />
            <Campo etiqueta="Fecha de nacimiento" nombre="fecha_nacimiento" tipo="date" estado={estado} />
            <Campo etiqueta="Sexo" nombre="sexo" tipo="select" opciones={OPCIONES_SEXO} estado={estado} />
            <Campo etiqueta="Teléfono (opcional)" nombre="telefono" tipo="tel" estado={estado} />
            <Campo etiqueta="Dirección (opcional)" nombre="direccion" estado={estado} clase="sm:col-span-3" />
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div>
          <h2 className="font-semibold">Apoderado</h2>
          <p className="text-sm text-muted-foreground">
            Obligatorio si el estudiante es menor de 18 años. Déjalo vacío solo si es mayor de edad y no tiene apoderado
            (frecuente en CEBA).
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Tipo de documento" nombre="apoderado_tipo_documento" tipo="select" valorInicial="dni" opciones={TIPOS_DOCUMENTO} estado={estado} />
          <Campo etiqueta="Número de documento" nombre="apoderado_numero_documento" estado={estado} autoComplete="off" />
          <Campo
            etiqueta="Parentesco"
            nombre="parentesco"
            tipo="select"
            opciones={PARENTESCOS.map((parentesco) => ({ valor: parentesco, texto: parentesco }))}
            estado={estado}
          />
          <Campo etiqueta="Nombres" nombre="apoderado_nombres" estado={estado} autoComplete="off" />
          <Campo etiqueta="Apellidos" nombre="apoderado_apellidos" estado={estado} autoComplete="off" />
          <Campo etiqueta="Teléfono" nombre="apoderado_telefono" tipo="tel" estado={estado} />
          <Campo etiqueta="Correo (opcional)" nombre="apoderado_correo" tipo="email" estado={estado} clase="sm:col-span-3" />
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Sección</h2>
        <select
          key={estado.valores.seccion_id ?? ""}
          name="seccion_id"
          defaultValue={estado.valores.seccion_id ?? ""}
          aria-invalid={Boolean(errorSeccion)}
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
        >
          <option value="" disabled>
            Elige grado y sección…
          </option>
          {[...grupos.entries()].map(([grupo, lista]) => (
            <optgroup key={grupo} label={grupo}>
              {lista.map((seccion) => {
                const libres = seccion.vacantes - seccion.ocupadas;
                return (
                  <option key={seccion.id} value={seccion.id} disabled={libres <= 0}>
                    Sección {seccion.seccion} — {libres > 0 ? `${libres} ${libres === 1 ? "vacante" : "vacantes"}` : "sin vacantes"}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </select>
        {errorSeccion && <p className="text-sm text-peligro">{errorSeccion}</p>}

        <label className={cn("flex gap-3 rounded-lg border p-4 text-sm", errorConsentimiento ? "border-peligro" : "border-border")}>
          <input type="checkbox" name="consentimiento" defaultChecked={estado.valores.consentimiento === "on"} className="mt-0.5 size-5 shrink-0 accent-primary" />
          <span>
            El apoderado, o el estudiante si es mayor de edad, autoriza al colegio a tratar estos datos personales (incluida
            su foto, si se registra) para la gestión académica y administrativa, conforme a la Ley 29733 de Protección de
            Datos Personales.
          </span>
        </label>
        {errorConsentimiento && <p className="text-sm text-peligro">{errorConsentimiento}</p>}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enviando} className="h-11 px-6">
          {enviando ? "Matriculando…" : "Matricular"}
        </Button>
        {estado.mensaje && <p className="text-sm text-peligro">{estado.mensaje}</p>}
      </div>
    </form>
  );
}