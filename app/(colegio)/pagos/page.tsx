import { ChevronRight, ListChecks } from "lucide-react";
import Link from "next/link";
import { exigirPermiso, tienePermiso } from "@/lib/auth/sesion";

export default async function PaginaPagos() {
  await exigirPermiso("pagos.ver");
  const puedeConfigurar = await tienePermiso("pagos.configurar");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Pagos</h1>
        <p className="text-sm text-muted-foreground">Cobros, cuotas y morosidad del periodo activo.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {puedeConfigurar && (
          <Link
            href="/pagos/conceptos"
            className="flex items-center gap-4 rounded-xl border border-border bg-card p-5 hover:border-primary"
          >
            <ListChecks className="size-6 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Conceptos y cuotas</p>
              <p className="text-sm text-muted-foreground">Matrícula, pensiones y cronograma</p>
            </div>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
          </Link>
        )}
      </div>
    </div>
  );
}