import { CalendarCheck, TriangleAlert, Users, Wallet } from "lucide-react";
import { obtenerSesion, tienePermiso } from "@/lib/auth/sesion";
import { formatearSoles } from "@/lib/dinero";
import { contarMatriculados, obtenerPeriodoActivo } from "@/lib/services/matriculas";
import { cobradoDelMes, listarMorosos } from "@/lib/services/pagos";
import { hoyLima } from "@/lib/utils";

export default async function PaginaResumen() {
  const sesion = await obtenerSesion();
  const periodo = sesion ? await obtenerPeriodoActivo(sesion.colegio_id) : null;
  const matriculados = sesion && periodo ? await contarMatriculados(sesion.colegio_id, periodo.id) : null;

  // Las cifras de dinero solo para quien puede ver los pagos
  const verPagos = sesion ? await tienePermiso("pagos.ver") : false;
  const [cobrado, morosos] =
    sesion && verPagos
      ? await Promise.all([
          cobradoDelMes(sesion.colegio_id, hoyLima()),
          periodo ? listarMorosos(sesion.colegio_id, periodo.id) : Promise.resolve([]),
        ])
      : [null, null];
  const morososVigentes = morosos?.filter((moroso) => moroso.estado === "activa" || moroso.estado === "pendiente").length ?? 0;
  const tasa = matriculados ? Math.round((morososVigentes / matriculados) * 100) : 0;
  const mes = new Intl.DateTimeFormat("es-PE", { month: "long", timeZone: "America/Lima" }).format(new Date());

  const indicadores = [
    {
      titulo: "Matriculados",
      valor: matriculados === null ? "—" : String(matriculados),
      nota: periodo ? `Periodo ${periodo.nombre}` : "Sin periodo activo",
      icono: Users,
      destacado: false,
    },
    {
      titulo: "Cobrado este mes",
      valor: cobrado === null ? "—" : formatearSoles(cobrado),
      nota: cobrado === null ? "Requiere permiso de pagos" : `Recibos válidos de ${mes}`,
      icono: Wallet,
      destacado: true,
    },
    {
      titulo: "Morosidad",
      valor: morosos === null || !matriculados ? "—" : `${tasa}%`,
      nota: morosos === null ? "Requiere permiso de pagos" : `${morososVigentes} alumnos con cuotas vencidas`,
      icono: TriangleAlert,
      destacado: false,
    },
    { titulo: "Asistencia de hoy", valor: "—", nota: "Llega con el módulo de asistencia", icono: CalendarCheck, destacado: false },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Resumen</h1>
        <p className="text-sm text-muted-foreground">Rol: {sesion?.roles.join(", ") || "sin rol"}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {indicadores.map((indicador) => {
          const Icono = indicador.icono;
          return (
            <div
              key={indicador.titulo}
              className={
                indicador.destacado
                  ? "rounded-xl bg-primary p-4 text-primary-foreground"
                  : "rounded-xl border border-border bg-card p-4"
              }
            >
              <div className="flex items-start justify-between gap-2">
                <p className={indicador.destacado ? "text-sm opacity-90" : "text-sm text-muted-foreground"}>
                  {indicador.titulo}
                </p>
                <Icono className="size-5 shrink-0 opacity-80" />
              </div>
              <p className="mt-2 text-3xl font-semibold tabular-nums">{indicador.valor}</p>
              <p className={indicador.destacado ? "mt-1 text-xs opacity-80" : "mt-1 text-xs text-muted-foreground"}>
                {indicador.nota}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">
        <section className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
          <h2 className="font-semibold">Cobros por mes</h2>
          <div className="mt-4 flex h-48 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
            El gráfico llegará con el módulo de reportes
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">Estados de ejemplo</h2>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <span className="rounded-md bg-exito/15 px-2.5 py-1 text-exito">Pagado</span>
            <span className="rounded-md bg-alerta/15 px-2.5 py-1 text-alerta">Por vencer</span>
            <span className="rounded-md bg-peligro/15 px-2.5 py-1 text-peligro">Vencido</span>
          </div>
        </section>
      </div>
    </div>
  );
}