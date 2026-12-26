import { ArrowLeft, MessageCircle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { exigirPermiso } from "@/lib/auth/sesion";
import { formatearSoles } from "@/lib/dinero";
import { contarMatriculados, obtenerPeriodoActivo } from "@/lib/services/matriculas";
import { listarMorosos, type Moroso } from "@/lib/services/pagos";
import { formatearFecha, hoyLima } from "@/lib/utils";

export default async function PaginaMorosidad() {
  const sesion = await exigirPermiso("pagos.ver");
  const periodo = await obtenerPeriodoActivo(sesion.colegio_id);

  if (!periodo) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-2xl font-semibold">Morosidad</h1>
        <p className="flex items-center gap-2 rounded-lg bg-alerta/15 px-4 py-3 text-sm text-alerta">
          <TriangleAlert className="size-4 shrink-0" />
          No hay un periodo activo.
        </p>
      </div>
    );
  }

  const [morosos, matriculados] = await Promise.all([
    listarMorosos(sesion.colegio_id, periodo.id),
    contarMatriculados(sesion.colegio_id, periodo.id),
  ]);
  const deudaTotal = morosos.reduce((suma, moroso) => suma + moroso.deuda_centimos, 0);
  const vigentesMorosos = morosos.filter((moroso) => moroso.estado === "activa" || moroso.estado === "pendiente").length;
  const tasa = matriculados > 0 ? Math.round((vigentesMorosos / matriculados) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-3">
        <Link href="/pagos" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Pagos
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">Morosidad</h1>
          <p className="text-sm text-muted-foreground">
            Cuotas vencidas y sin pagar al {formatearFecha(hoyLima())} · Periodo {periodo.nombre}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Indicador titulo="Deuda vencida" valor={formatearSoles(deudaTotal)} peligro={deudaTotal > 0} />
        <Indicador titulo="Alumnos con deuda" valor={String(morosos.length)} />
        <Indicador titulo="Morosidad" valor={`${tasa}%`} nota={`${vigentesMorosos} de ${matriculados} matriculados`} />
      </div>

      {morosos.length === 0 ? (
        <section className="rounded-xl border border-dashed border-border p-8 text-center">
          <h2 className="font-semibold">Nadie tiene cuotas vencidas</h2>
          <p className="mt-1 text-sm text-muted-foreground">Todos los pagos vencidos están al día.</p>
        </section>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {morosos.map((moroso) => (
            <FilaMoroso key={moroso.matricula_id} moroso={moroso} />
          ))}
        </ul>
      )}
    </div>
  );
}

function FilaMoroso({ moroso }: { moroso: Moroso }) {
  const nombre = `${[moroso.apellido_paterno, moroso.apellido_materno].filter(Boolean).join(" ")}, ${moroso.nombres}`;
  // Solo celulares peruanos (9 digitos que empiezan con 9) pueden abrir WhatsApp
  const whatsapp = moroso.telefono && /^9[0-9]{8}$/.test(moroso.telefono) ? `https://wa.me/51${moroso.telefono}` : null;

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
      <div className="min-w-0 flex-1">
        <Link href={`/matriculas/${moroso.matricula_id}`} className="font-medium hover:text-primary hover:underline">
          {nombre}
        </Link>
        <p className="text-sm text-muted-foreground">
          {moroso.grado} {moroso.seccion}
          {moroso.estado === "retirada" || moroso.estado === "trasladada" ? " · Retirado" : ""} · {moroso.cuotas_vencidas}{" "}
          {moroso.cuotas_vencidas === 1 ? "cuota vencida" : "cuotas vencidas"} desde {formatearFecha(moroso.vencida_desde)}
        </p>
        {moroso.apoderado && (
          <p className="text-sm text-muted-foreground">
            {moroso.apoderado}
            {moroso.telefono && ` · ${moroso.telefono}`}
          </p>
        )}
      </div>
      <p className="font-semibold tabular-nums text-peligro">{formatearSoles(moroso.deuda_centimos)}</p>
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium hover:bg-accent"
        >
          <MessageCircle className="size-4" />
          WhatsApp
        </a>
      )}
    </li>
  );
}

function Indicador({ titulo, valor, nota, peligro = false }: { titulo: string; valor: string; nota?: string; peligro?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className={peligro ? "mt-1 text-2xl font-semibold tabular-nums text-peligro" : "mt-1 text-2xl font-semibold tabular-nums"}>
        {valor}
      </p>
      {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
    </div>
  );
}