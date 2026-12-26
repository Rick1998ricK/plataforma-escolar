import { ChevronRight, HandCoins, ListChecks, TriangleAlert, Wallet } from "lucide-react";
import Link from "next/link";
import { exigirPermiso, tienePermiso } from "@/lib/auth/sesion";

export default async function PaginaPagos() {
  await exigirPermiso("pagos.ver");
  const [puedeConfigurar, puedeCobrar] = await Promise.all([
    tienePermiso("pagos.configurar"),
    tienePermiso("pagos.registrar"),
  ]);

  const tarjetas = [
    puedeCobrar && {
      ruta: "/matriculas",
      icono: HandCoins,
      titulo: "Cobrar",
      texto: "Busca al alumno y cobra desde su ficha",
    },
    {
      ruta: "/pagos/morosidad",
      icono: TriangleAlert,
      titulo: "Morosidad",
      texto: "Quién debe y cuánto, con su apoderado",
    },
    {
      ruta: "/pagos/caja",
      icono: Wallet,
      titulo: "Caja del día",
      texto: "Recibos y totales por método de pago",
    },
    puedeConfigurar && {
      ruta: "/pagos/conceptos",
      icono: ListChecks,
      titulo: "Conceptos y cuotas",
      texto: "Matrícula, pensiones y cronograma",
    },
  ].filter((tarjeta) => tarjeta !== false);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Pagos</h1>
        <p className="text-sm text-muted-foreground">Cobros, cuotas y morosidad del periodo activo.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tarjetas.map((tarjeta) => {
          const Icono = tarjeta.icono;
          return (
            <Link
              key={tarjeta.ruta}
              href={tarjeta.ruta}
              className="flex items-center gap-4 rounded-xl border border-border bg-card p-5 hover:border-primary"
            >
              <Icono className="size-6 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{tarjeta.titulo}</p>
                <p className="text-sm text-muted-foreground">{tarjeta.texto}</p>
              </div>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}