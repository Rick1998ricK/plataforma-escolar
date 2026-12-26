import { and, asc, count, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { conceptos_pago, cuotas, etapas, periodos_academicos } from "@/lib/db/schema";
import { MESES, type DatosConcepto, type DatosPensiones } from "@/lib/validaciones/pagos";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).

export class ErrorPagos extends Error {}

export async function listarConceptos(colegio_id: string, periodo_id: string) {
  const generadas = db
    .select({ concepto_id: cuotas.concepto_id, total: count().as("total") })
    .from(cuotas)
    .where(eq(cuotas.colegio_id, colegio_id))
    .groupBy(cuotas.concepto_id)
    .as("generadas");

  return db
    .select({
      id: conceptos_pago.id,
      nombre: conceptos_pago.nombre,
      tipo: conceptos_pago.tipo,
      monto_centimos: conceptos_pago.monto_centimos,
      fecha_vencimiento: conceptos_pago.fecha_vencimiento,
      etapa: etapas.nombre,
      cuotas: sql<number>`coalesce(${generadas.total}, 0)`.mapWith(Number),
    })
    .from(conceptos_pago)
    .leftJoin(etapas, eq(etapas.id, conceptos_pago.etapa_id))
    .leftJoin(generadas, eq(generadas.concepto_id, conceptos_pago.id))
    .where(and(eq(conceptos_pago.colegio_id, colegio_id), eq(conceptos_pago.periodo_id, periodo_id)))
    .orderBy(asc(conceptos_pago.fecha_vencimiento), asc(conceptos_pago.orden), asc(conceptos_pago.nombre));
}

export async function listarEtapasDelPeriodo(colegio_id: string, periodo_id: string) {
  return db
    .select({ id: etapas.id, nombre: etapas.nombre })
    .from(etapas)
    .where(and(eq(etapas.colegio_id, colegio_id), eq(etapas.periodo_id, periodo_id)))
    .orderBy(asc(etapas.orden), asc(etapas.nombre));
}

type Transaccion = Parameters<Parameters<typeof db.transaction>[0]>[0];

// El periodo debe ser del colegio y no estar cerrado; la etapa, del mismo periodo
async function revisarPeriodoYEtapa(tx: Transaccion, colegio_id: string, periodo_id: string, etapa_id: string | null) {
  const [periodo] = await tx
    .select({
      estado: periodos_academicos.estado,
      fecha_inicio: periodos_academicos.fecha_inicio,
      fecha_fin: periodos_academicos.fecha_fin,
    })
    .from(periodos_academicos)
    .where(and(eq(periodos_academicos.id, periodo_id), eq(periodos_academicos.colegio_id, colegio_id)));
  if (!periodo) throw new ErrorPagos("No encontramos ese periodo.");
  if (periodo.estado === "cerrado") throw new ErrorPagos("El periodo está cerrado y no se puede modificar.");

  if (etapa_id) {
    const [etapa] = await tx
      .select({ id: etapas.id })
      .from(etapas)
      .where(and(eq(etapas.id, etapa_id), eq(etapas.colegio_id, colegio_id), eq(etapas.periodo_id, periodo_id)));
    if (!etapa) throw new ErrorPagos("Esa etapa no pertenece a este periodo.");
  }
  return periodo;
}

// Evita crear dos veces el mismo concepto para la misma etapa
async function revisarNombresLibres(tx: Transaccion, colegio_id: string, periodo_id: string, etapa_id: string | null, nombres: string[]) {
  const existentes = await tx
    .select({ nombre: conceptos_pago.nombre })
    .from(conceptos_pago)
    .where(
      and(
        eq(conceptos_pago.colegio_id, colegio_id),
        eq(conceptos_pago.periodo_id, periodo_id),
        etapa_id ? eq(conceptos_pago.etapa_id, etapa_id) : sql`${conceptos_pago.etapa_id} is null`,
      ),
    );
  const repetido = nombres.find((nombre) =>
    existentes.some((existente) => existente.nombre.toLowerCase() === nombre.toLowerCase()),
  );
  if (repetido) throw new ErrorPagos(`Ya existe "${repetido}" para esa etapa.`);
}

export async function crearConcepto(colegio_id: string, datos: DatosConcepto) {
  await db.transaction(async (tx) => {
    const periodo = await revisarPeriodoYEtapa(tx, colegio_id, datos.periodo_id, datos.etapa_id);
    if (datos.fecha_vencimiento < periodo.fecha_inicio || datos.fecha_vencimiento > periodo.fecha_fin) {
      throw new ErrorPagos("La fecha de vencimiento debe estar dentro del periodo.");
    }
    await revisarNombresLibres(tx, colegio_id, datos.periodo_id, datos.etapa_id, [datos.nombre]);

    await tx.insert(conceptos_pago).values({
      colegio_id,
      periodo_id: datos.periodo_id,
      etapa_id: datos.etapa_id,
      nombre: datos.nombre,
      tipo: datos.tipo,
      monto_centimos: datos.monto,
      fecha_vencimiento: datos.fecha_vencimiento,
    });
  });
}

// "Pensión marzo", "Pensión abril"... una por mes, con vencimiento en el dia elegido
export async function crearPensiones(colegio_id: string, datos: DatosPensiones) {
  return db.transaction(async (tx) => {
    const periodo = await revisarPeriodoYEtapa(tx, colegio_id, datos.periodo_id, datos.etapa_pension);
    const anio = Number(periodo.fecha_inicio.slice(0, 4));

    const nuevos = [];
    for (let mes = datos.mes_desde; mes <= datos.mes_hasta; mes++) {
      // Si el mes no tiene ese dia (31 de abril), se usa el ultimo dia del mes
      const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
      const dia = Math.min(datos.dia_vencimiento, ultimoDia);
      const fecha = `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
      const nombreMes = MESES[mes - 1];

      if (fecha < periodo.fecha_inicio || fecha > periodo.fecha_fin) {
        throw new ErrorPagos(`El vencimiento de ${nombreMes} (${fecha}) queda fuera del periodo.`);
      }
      nuevos.push({
        colegio_id,
        periodo_id: datos.periodo_id,
        etapa_id: datos.etapa_pension,
        nombre: `Pensión ${nombreMes}`,
        tipo: "pension" as const,
        monto_centimos: datos.monto_pension,
        fecha_vencimiento: fecha,
        orden: mes,
      });
    }

    await revisarNombresLibres(tx, colegio_id, datos.periodo_id, datos.etapa_pension, nuevos.map((nuevo) => nuevo.nombre));
    await tx.insert(conceptos_pago).values(nuevos);
    return nuevos.length;
  });
}

export async function eliminarConcepto(colegio_id: string, concepto_id: string) {
  await db.transaction(async (tx) => {
    const [concepto] = await tx
      .select({ periodo_id: conceptos_pago.periodo_id })
      .from(conceptos_pago)
      .where(and(eq(conceptos_pago.id, concepto_id), eq(conceptos_pago.colegio_id, colegio_id)));
    if (!concepto) throw new ErrorPagos("No encontramos ese concepto. Recarga la página.");
    await revisarPeriodoYEtapa(tx, colegio_id, concepto.periodo_id, null);

    const [generadas] = await tx.select({ total: count() }).from(cuotas).where(eq(cuotas.concepto_id, concepto_id));
    if ((generadas?.total ?? 0) > 0) {
      throw new ErrorPagos("No se puede eliminar: ya se generaron cuotas de este concepto.");
    }
    await tx.delete(conceptos_pago).where(eq(conceptos_pago.id, concepto_id));
  });
}

// Crea las cuotas que falten: cada matricula vigente x cada concepto que le corresponde
// (los de su etapa y los de "todas las etapas"). Si una cuota ya existe, se salta.
// Si se pasa matricula_id, solo se generan las de esa matricula.
export async function generarCuotas(
  ejecutor: Pick<typeof db, "execute">,
  colegio_id: string,
  periodo_id: string,
  matricula_id?: string,
) {
  const filas = await ejecutor.execute(sql`
    insert into cuotas (colegio_id, matricula_id, concepto_id, monto_centimos, fecha_vencimiento)
    select m.colegio_id, m.id, c.id, c.monto_centimos, c.fecha_vencimiento
    from matriculas m
    join secciones s on s.id = m.seccion_id
    join grados g on g.id = s.grado_id
    join conceptos_pago c
      on c.periodo_id = m.periodo_id
     and c.colegio_id = m.colegio_id
     and (c.etapa_id is null or c.etapa_id = g.etapa_id)
    where m.colegio_id = ${colegio_id}
      and m.periodo_id = ${periodo_id}
      and m.estado in ('pendiente', 'activa')
      ${matricula_id ? sql`and m.id = ${matricula_id}` : sql``}
    on conflict (matricula_id, concepto_id) do nothing
    returning id
  `);
  return filas.length;
}