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