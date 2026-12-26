import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { conceptos_pago, correlativos, cuotas, etapas, pagos, periodos_academicos } from "@/lib/db/schema";
import { hoyLima } from "@/lib/utils";
import { MESES, type DatosConcepto, type DatosPago, type DatosPensiones } from "@/lib/validaciones/pagos";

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

// ===== Estado de cuenta y cobros =====

export const SERIE_RECIBO = "R001";

export type EstadoCuota = "pagada" | "vencida" | "por_vencer";

export async function obtenerEstadoCuenta(colegio_id: string, matricula_id: string) {
  const listaCuotas = await db
    .select({
      id: cuotas.id,
      concepto: conceptos_pago.nombre,
      monto_centimos: cuotas.monto_centimos,
      descuento_centimos: cuotas.descuento_centimos,
      motivo_descuento: cuotas.motivo_descuento,
      fecha_vencimiento: cuotas.fecha_vencimiento,
    })
    .from(cuotas)
    .innerJoin(conceptos_pago, eq(conceptos_pago.id, cuotas.concepto_id))
    .where(and(eq(cuotas.matricula_id, matricula_id), eq(cuotas.colegio_id, colegio_id)))
    .orderBy(asc(cuotas.fecha_vencimiento), asc(conceptos_pago.orden), asc(conceptos_pago.nombre));

  const listaPagos = listaCuotas.length
    ? await db
        .select({
          id: pagos.id,
          cuota_id: pagos.cuota_id,
          monto_centimos: pagos.monto_centimos,
          fecha_pago: pagos.fecha_pago,
          metodo: pagos.metodo,
          numero_operacion: pagos.numero_operacion,
          serie: pagos.serie,
          numero: pagos.numero,
          anulado: pagos.anulado,
          motivo_anulacion: pagos.motivo_anulacion,
        })
        .from(pagos)
        .where(and(inArray(pagos.cuota_id, listaCuotas.map((cuota) => cuota.id)), eq(pagos.colegio_id, colegio_id)))
        .orderBy(asc(pagos.fecha_pago), asc(pagos.numero))
    : [];

  const hoy = hoyLima();
  const cuotasConSaldo = listaCuotas.map((cuota) => {
    const pagosCuota = listaPagos.filter((pago) => pago.cuota_id === cuota.id);
    // Los pagos anulados no cuentan
    const pagado = pagosCuota.filter((pago) => !pago.anulado).reduce((suma, pago) => suma + pago.monto_centimos, 0);
    const saldo = cuota.monto_centimos - cuota.descuento_centimos - pagado;
    const estado: EstadoCuota = saldo <= 0 ? "pagada" : cuota.fecha_vencimiento < hoy ? "vencida" : "por_vencer";
    return { ...cuota, pagado_centimos: pagado, saldo_centimos: Math.max(saldo, 0), estado, pagos: pagosCuota };
  });

  const sumar = (lista: typeof cuotasConSaldo, campo: "saldo_centimos" | "pagado_centimos") =>
    lista.reduce((suma, cuota) => suma + cuota[campo], 0);

  return {
    cuotas: cuotasConSaldo,
    totales: {
      pagado: sumar(cuotasConSaldo, "pagado_centimos"),
      saldo: sumar(cuotasConSaldo, "saldo_centimos"),
      vencido: sumar(cuotasConSaldo.filter((cuota) => cuota.estado === "vencida"), "saldo_centimos"),
    },
  };
}

export type EstadoCuenta = Awaited<ReturnType<typeof obtenerEstadoCuenta>>;

export async function registrarPago(colegio_id: string, usuario_id: string, datos: DatosPago) {
  return db.transaction(async (tx) => {
    // 1. Bloquear la cuota: si otra persona cobra la misma cuota, espera su turno
    const [cuota] = await tx
      .select({ id: cuotas.id, monto: cuotas.monto_centimos, descuento: cuotas.descuento_centimos })
      .from(cuotas)
      .where(and(eq(cuotas.id, datos.cuota_id), eq(cuotas.colegio_id, colegio_id)))
      .for("update");
    if (!cuota) throw new ErrorPagos("No encontramos esa cuota. Recarga la página.");

    // 2. ¿Cuanto falta pagar? (contado despues de bloquear)
    const [pagado] = await tx
      .select({ total: sql<number>`coalesce(sum(${pagos.monto_centimos}), 0)`.mapWith(Number) })
      .from(pagos)
      .where(and(eq(pagos.cuota_id, cuota.id), eq(pagos.anulado, false)));
    const saldo = cuota.monto - cuota.descuento - (pagado?.total ?? 0);
    if (saldo <= 0) throw new ErrorPagos("Esta cuota ya está pagada.");
    if (datos.monto > saldo) {
      throw new ErrorPagos(`El monto supera lo que falta pagar (S/ ${(saldo / 100).toFixed(2)}).`);
    }

    // 3. Siguiente numero de recibo. Si la serie no existe, empieza en 1.
    //    "on conflict do update" suma 1 y bloquea la fila: nunca se repite un numero.
    const [correlativo] = await tx
      .insert(correlativos)
      .values({ colegio_id, serie: SERIE_RECIBO, ultimo_numero: 1 })
      .onConflictDoUpdate({
        target: [correlativos.colegio_id, correlativos.serie],
        set: { ultimo_numero: sql`${correlativos.ultimo_numero} + 1` },
      })
      .returning({ numero: correlativos.ultimo_numero });

    // 4. El pago
    await tx.insert(pagos).values({
      colegio_id,
      cuota_id: cuota.id,
      monto_centimos: datos.monto,
      fecha_pago: datos.fecha_pago,
      metodo: datos.metodo,
      numero_operacion: datos.numero_operacion || null,
      serie: SERIE_RECIBO,
      numero: correlativo.numero,
      registrado_por: usuario_id,
    });

    return { serie: SERIE_RECIBO, numero: correlativo.numero };
  });
}

export async function anularPago(colegio_id: string, usuario_id: string, pago_id: string, motivo: string) {
  const anulados = await db
    .update(pagos)
    .set({ anulado: true, motivo_anulacion: motivo, anulado_por: usuario_id, anulado_en: new Date() })
    .where(and(eq(pagos.id, pago_id), eq(pagos.colegio_id, colegio_id), eq(pagos.anulado, false)))
    .returning({ serie: pagos.serie, numero: pagos.numero });
  if (anulados.length === 0) throw new ErrorPagos("Ese pago no existe o ya estaba anulado.");
  return anulados[0];
}