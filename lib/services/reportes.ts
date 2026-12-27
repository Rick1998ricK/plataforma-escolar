import { and, asc, count, countDistinct, eq, gte, inArray, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { alumnos, asistencias, cuotas, etapas, grados, matriculas, pagos, periodos_academicos, secciones } from "@/lib/db/schema";
import { hoyLima } from "@/lib/utils";

// Toda funcion recibe colegio_id y filtra por el (Drizzle usa la llave maestra).
// Los reportes solo LEEN: nunca cambian datos.

const VIGENTES = ["pendiente", "activa"] as const;

// "2027-03" -> primer y ultimo dia del mes
export function limitesDelMes(mes: string) {
  const [anio, numero] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(anio, numero, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

// Las secciones de un periodo, en su orden (base de varios reportes)
async function seccionesDelPeriodo(colegio_id: string, periodo_id: string) {
  return db
    .select({ id: secciones.id, etapa: etapas.nombre, grado: grados.nombre, seccion: secciones.nombre, vacantes: secciones.vacantes })
    .from(secciones)
    .innerJoin(grados, eq(grados.id, secciones.grado_id))
    .innerJoin(etapas, eq(etapas.id, grados.etapa_id))
    .where(and(eq(secciones.colegio_id, colegio_id), eq(etapas.periodo_id, periodo_id)))
    .orderBy(asc(etapas.orden), asc(etapas.nombre), asc(grados.orden), asc(grados.nombre), asc(secciones.nombre));
}

// ===== 1. Cobros por mes =====
// Suma de recibos validos (no anulados) de cada mes del año
export async function cobrosPorMes(colegio_id: string, anio: number) {
  const mes = sql<number>`extract(month from ${pagos.fecha_pago})::int`;
  const filas = await db
    .select({ mes, total: sql<number>`sum(${pagos.monto_centimos})`.mapWith(Number), recibos: count() })
    .from(pagos)
    .where(
      and(
        eq(pagos.colegio_id, colegio_id),
        eq(pagos.anulado, false),
        gte(pagos.fecha_pago, `${anio}-01-01`),
        lte(pagos.fecha_pago, `${anio}-12-31`),
      ),
    )
    .groupBy(mes);

  // Siempre 12 meses, aunque alguno no tenga cobros
  return Array.from({ length: 12 }, (_, indice) => {
    const fila = filas.find((f) => f.mes === indice + 1);
    return { mes: indice + 1, total_centimos: fila?.total ?? 0, recibos: fila?.recibos ?? 0 };
  });
}

// ===== 2. Matriculados por seccion =====
export async function matriculadosPorSeccion(colegio_id: string, periodo_id: string) {
  const [lista, conteos] = await Promise.all([
    seccionesDelPeriodo(colegio_id, periodo_id),
    db
      .select({
        seccion_id: matriculas.seccion_id,
        total: count(),
        hombres: sql<number>`count(*) filter (where ${alumnos.sexo} = 'hombre')`.mapWith(Number),
        mujeres: sql<number>`count(*) filter (where ${alumnos.sexo} = 'mujer')`.mapWith(Number),
      })
      .from(matriculas)
      .innerJoin(alumnos, eq(alumnos.id, matriculas.alumno_id))
      .where(and(eq(matriculas.colegio_id, colegio_id), eq(matriculas.periodo_id, periodo_id), inArray(matriculas.estado, [...VIGENTES])))
      .groupBy(matriculas.seccion_id),
  ]);

  return lista.map((seccion) => {
    const conteo = conteos.find((c) => c.seccion_id === seccion.id);
    return { ...seccion, total: conteo?.total ?? 0, hombres: conteo?.hombres ?? 0, mujeres: conteo?.mujeres ?? 0 };
  });
}

// ===== 3. Morosidad por seccion =====
// Misma regla que la lista de morosos: cuotas vencidas con saldo; al retirado
// solo se le cuentan las que vencieron antes de su retiro.
export async function morosidadPorSeccion(colegio_id: string, periodo_id: string) {
  const pagado = db
    .select({ cuota_id: pagos.cuota_id, total: sql<number>`sum(${pagos.monto_centimos})`.as("total") })
    .from(pagos)
    .where(and(eq(pagos.colegio_id, colegio_id), eq(pagos.anulado, false)))
    .groupBy(pagos.cuota_id)
    .as("pagado");
  const saldo = sql<number>`(${cuotas.monto_centimos} - ${cuotas.descuento_centimos} - coalesce(${pagado.total}, 0))`;

  const [lista, matriculados, deudas] = await Promise.all([
    seccionesDelPeriodo(colegio_id, periodo_id),
    db
      .select({ seccion_id: matriculas.seccion_id, total: count() })
      .from(matriculas)
      .where(and(eq(matriculas.colegio_id, colegio_id), eq(matriculas.periodo_id, periodo_id), inArray(matriculas.estado, [...VIGENTES])))
      .groupBy(matriculas.seccion_id),
    db
      .select({
        seccion_id: matriculas.seccion_id,
        morosos: countDistinct(matriculas.id),
        morosos_vigentes: sql<number>`count(distinct ${matriculas.id}) filter (where ${matriculas.estado} in ('pendiente', 'activa'))`.mapWith(Number),
        deuda: sql<number>`sum(${saldo})`.mapWith(Number),
      })
      .from(cuotas)
      .innerJoin(matriculas, eq(matriculas.id, cuotas.matricula_id))
      .leftJoin(pagado, eq(pagado.cuota_id, cuotas.id))
      .where(
        and(
          eq(cuotas.colegio_id, colegio_id),
          eq(matriculas.periodo_id, periodo_id),
          lt(cuotas.fecha_vencimiento, hoyLima()),
          sql`${saldo} > 0`,
          or(inArray(matriculas.estado, [...VIGENTES]), sql`${cuotas.fecha_vencimiento} <= ${matriculas.fecha_retiro}`),
        ),
      )
      .groupBy(matriculas.seccion_id),
  ]);

  return lista.map((seccion) => {
    const deuda = deudas.find((d) => d.seccion_id === seccion.id);
    const alumnosVigentes = matriculados.find((m) => m.seccion_id === seccion.id)?.total ?? 0;
    const morososVigentes = deuda?.morosos_vigentes ?? 0;
    return {
      ...seccion,
      alumnos: alumnosVigentes,
      morosos: deuda?.morosos ?? 0, // incluye retirados con deuda
      porcentaje: alumnosVigentes ? Math.round((morososVigentes / alumnosVigentes) * 100) : 0,
      deuda_centimos: deuda?.deuda ?? 0,
    };
  });
}

// ===== 4. Asistencia por seccion en un mes =====
export async function asistenciaPorSeccion(colegio_id: string, periodo_id: string, mes: string) {
  const { desde, hasta } = limitesDelMes(mes);
  const [lista, conteos] = await Promise.all([
    seccionesDelPeriodo(colegio_id, periodo_id),
    db
      .select({
        seccion_id: matriculas.seccion_id,
        dias: countDistinct(asistencias.fecha),
        presente: sql<number>`count(*) filter (where ${asistencias.estado} = 'presente')`.mapWith(Number),
        tarde: sql<number>`count(*) filter (where ${asistencias.estado} = 'tarde')`.mapWith(Number),
        falta: sql<number>`count(*) filter (where ${asistencias.estado} = 'falta')`.mapWith(Number),
        justificada: sql<number>`count(*) filter (where ${asistencias.estado} = 'justificada')`.mapWith(Number),
      })
      .from(asistencias)
      .innerJoin(matriculas, eq(matriculas.id, asistencias.matricula_id))
      .where(
        and(
          eq(asistencias.colegio_id, colegio_id),
          eq(matriculas.periodo_id, periodo_id),
          gte(asistencias.fecha, desde),
          lte(asistencias.fecha, hasta),
        ),
      )
      .groupBy(matriculas.seccion_id),
  ]);

  return lista.map((seccion) => {
    const c = conteos.find((fila) => fila.seccion_id === seccion.id);
    const presente = c?.presente ?? 0;
    const tarde = c?.tarde ?? 0;
    const falta = c?.falta ?? 0;
    const justificada = c?.justificada ?? 0;
    const registros = presente + tarde + falta + justificada;
    return {
      ...seccion,
      dias: c?.dias ?? 0,
      presente,
      tarde,
      falta,
      justificada,
      // Asistio = presente o tarde (la misma regla de la ficha)
      porcentaje: registros ? Math.round(((presente + tarde) / registros) * 100) : null,
    };
  });
}

// El periodo activo con sus fechas (para limitar los meses de asistencia)
export async function periodoParaReportes(colegio_id: string) {
  const [periodo] = await db
    .select({ id: periodos_academicos.id, nombre: periodos_academicos.nombre, fecha_inicio: periodos_academicos.fecha_inicio, fecha_fin: periodos_academicos.fecha_fin })
    .from(periodos_academicos)
    .where(and(eq(periodos_academicos.colegio_id, colegio_id), eq(periodos_academicos.estado, "activo")))
    .limit(1);
  return periodo ?? null;
}