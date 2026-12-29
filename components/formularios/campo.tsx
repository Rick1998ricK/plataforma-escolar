"use client";

import { CalendarDays } from "lucide-react";
import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { EstadoFormulario } from "@/lib/validaciones/estructura";

type Props = {
  etiqueta: string;
  nombre: string;
  estado: EstadoFormulario;
  tipo?: "text" | "date" | "email" | "tel" | "password" | "select";
  placeholder?: string;
  valorInicial?: string;
  opciones?: { valor: string; texto: string }[];
  autoComplete?: string;
  clase?: string;
};

// Campo de formulario con su etiqueta y su mensaje de error
export function Campo({ etiqueta, nombre, estado, tipo = "text", placeholder, valorInicial = "", opciones, autoComplete, clase }: Props) {
  const error = estado.errores[nombre]?.[0];
  const valor = estado.valores[nombre] ?? valorInicial;

  return (
    <div className={cn("min-w-0 space-y-1.5", clase)}>
      <Label htmlFor={nombre}>{etiqueta}</Label>
      {tipo === "select" ? (
        <select
          // La key cambia con el valor: tras un error, React vuelve a dibujar el select
          // con lo que se habia elegido (si no, lo regresa a "Elige…")
          key={`${nombre}:${valor}`}
          id={nombre}
          name={nombre}
          defaultValue={valor}
          aria-invalid={Boolean(error)}
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
        >
          <option value="" disabled>
            Elige…
          </option>
          {opciones?.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.texto}
            </option>
          ))}
        </select>
      ) : tipo === "date" ? (
        <EntradaFecha key={`${nombre}:${valor}`} id={nombre} nombre={nombre} valorInicial={valor} invalido={Boolean(error)} />
      ) : (
        <Input
          id={nombre}
          name={nombre}
          type={tipo}
          inputMode={tipo === "tel" ? "numeric" : undefined}
          placeholder={placeholder}
          defaultValue={valor}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          className="h-11"
        />
      )}
      {error && <p className="text-sm text-peligro">{error}</p>}
    </div>
  );
}

// ===== Fecha en dd/mm/aaaa =====
// El calendario del navegador muestra el formato segun el idioma de cada computadora.
// Este campo siempre muestra dd/mm/aaaa y envia al servidor "aaaa-mm-dd".

// "2026-03-15" -> "15/03/2026"
function aTexto(iso: string) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : "";
}

// Lo que se escribe -> "dd/mm/aaaa" con las barras puestas solas
function enmascarar(texto: string) {
  const numeros = texto.replace(/\D/g, "").slice(0, 8);
  if (numeros.length <= 2) return numeros;
  if (numeros.length <= 4) return `${numeros.slice(0, 2)}/${numeros.slice(2)}`;
  return `${numeros.slice(0, 2)}/${numeros.slice(2, 4)}/${numeros.slice(4)}`;
}

// ¿Es una fecha que existe? ("2026-02-30" no existe)
function esFechaReal(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const fecha = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === iso;
}

// "15/03/2026" -> "2026-03-15". Si esta incompleta se envia tal cual,
// y el servidor responde "Fecha inválida" (nunca se guarda una fecha a medias)
function aIso(texto: string) {
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  return partes ? `${partes[3]}-${partes[2]}-${partes[1]}` : texto;
}

type PropsFecha = {
  nombre: string;
  valorInicial?: string; // en formato "aaaa-mm-dd"
  id?: string;
  invalido?: boolean;
  className?: string;
  etiquetaAccesible?: string;
};

export function EntradaFecha({ nombre, valorInicial = "", id, invalido, className, etiquetaAccesible }: PropsFecha) {
  const [texto, setTexto] = useState(() => aTexto(valorInicial) || valorInicial);
  const calendario = useRef<HTMLInputElement>(null);

  function abrirCalendario() {
    try {
      calendario.current?.showPicker();
    } catch {
      calendario.current?.focus();
    }
  }

  return (
    <div className={cn("relative", className)}>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/aaaa"
        value={texto}
        onChange={(evento) => setTexto(enmascarar(evento.target.value))}
        maxLength={10}
        autoComplete="off"
        aria-invalid={invalido}
        aria-label={etiquetaAccesible}
        className="h-11 w-full pr-11 tabular-nums"
      />
      {/* Lo que realmente se envia en el formulario */}
      <input type="hidden" name={nombre} value={aIso(texto)} />

      {/* Boton para elegir en el calendario del navegador */}
      <button
        type="button"
        onClick={abrirCalendario}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
        aria-label="Abrir calendario"
      >
        <CalendarDays className="size-4" />
      </button>
      <input
        ref={calendario}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={esFechaReal(aIso(texto)) ? aIso(texto) : ""}
        onChange={(evento) => setTexto(aTexto(evento.target.value))}
        className="pointer-events-none absolute right-0 bottom-0 h-0 w-0 opacity-0"
      />
    </div>
  );
}