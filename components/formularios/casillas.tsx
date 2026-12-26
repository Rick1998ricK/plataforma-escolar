import { cn } from "@/lib/utils";

type Props = {
  nombre: string;
  opciones: { valor: string; texto: string; ayuda?: string }[];
  marcadas: string[];
  error?: string;
  columnas?: string;
};

// Grupo de casillas que se envian juntas con el mismo nombre (datos.getAll)
export function Casillas({ nombre, opciones, marcadas, error, columnas = "sm:grid-cols-2" }: Props) {
  return (
    <div className="space-y-2">
      <div className={cn("grid gap-2", columnas)}>
        {opciones.map((opcion) => (
          <label
            key={opcion.valor}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10"
          >
            <input
              type="checkbox"
              name={nombre}
              value={opcion.valor}
              defaultChecked={marcadas.includes(opcion.valor)}
              className="mt-0.5 size-4 shrink-0 accent-primary"
            />
            <span>
              {opcion.texto}
              {opcion.ayuda && <span className="block text-xs text-muted-foreground">{opcion.ayuda}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && <p className="text-sm text-peligro">{error}</p>}
    </div>
  );
}