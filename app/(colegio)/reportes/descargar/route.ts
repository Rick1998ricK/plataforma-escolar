import writeExcelFile, { type Row } from "write-excel-file/node";
import { obtenerSesion, tienePermiso } from "@/lib/auth/sesion";
import { obtenerColegioActual } from "@/lib/services/colegios";
import {
  asistenciaPorSeccion,
  cobrosPorMes,
  matriculadosPorSeccion,
  morosidadPorSeccion,
  periodoParaReportes,
} from "@/lib/services/reportes";
import { leerParametros, MESES, nombreDelMes } from "../parametros";

// Descarga de reportes en Excel: /reportes/descargar?reporte=cobros&anio=2027
// Es una "ruta" (no una pagina): por eso revisa ella misma la pulsera y el colegio.

const SOLES = "#,##0.00";
const titulo = (texto: string): Row => [{ value: texto, fontWeight: "bold" }];
const encabezado = (...textos: string[]): Row => textos.map((texto) => ({ value: texto, fontWeight: "bold" as const, backgroundColor: "#E5E7EB" }));

export async function GET(peticion: Request) {
  const sesion = await obtenerSesion();
  const colegio = await obtenerColegioActual();
  if (!sesion || !colegio || colegio.id !== sesion.colegio_id || !(await tienePermiso("reportes.ver"))) {
    return new Response("No autorizado", { status: 403 });
  }

  const url = new URL(peticion.url);
  const reporte = url.searchParams.get("reporte");
  const { anio, mes } = leerParametros({ anio: url.searchParams.get("anio"), mes: url.searchParams.get("mes") });
  const conDinero = reporte === "cobros" || reporte === "morosidad";
  if (conDinero && !(await tienePermiso("pagos.ver"))) return new Response("No autorizado", { status: 403 });

  const periodo = await periodoParaReportes(sesion.colegio_id);
  if (reporte !== "cobros" && !periodo) return new Response("No hay un periodo activo", { status: 404 });

  let filas: Row[];
  let anchos: number[];
  let archivo: string;
  let hoja: string;

  if (reporte === "cobros") {
    const datos = await cobrosPorMes(sesion.colegio_id, anio);
    const total = datos.reduce((suma, fila) => suma + fila.total_centimos, 0);
    filas = [
      titulo(`${colegio.nombre} · Cobros por mes ${anio}`),
      [],
      encabezado("Mes", "Recibos", "Cobrado (S/)"),
      ...datos.map((fila): Row => [{ value: MESES[fila.mes - 1] }, { value: fila.recibos }, { value: fila.total_centimos / 100, format: SOLES }]),
      [{ value: "Total", fontWeight: "bold" }, { value: datos.reduce((s, f) => s + f.recibos, 0), fontWeight: "bold" }, { value: total / 100, format: SOLES, fontWeight: "bold" }],
    ];
    anchos = [12, 10, 16];
    archivo = `cobros-${anio}`;
    hoja = "Cobros";
  } else if (reporte === "matriculados") {
    const datos = await matriculadosPorSeccion(sesion.colegio_id, periodo!.id);
    filas = [
      titulo(`${colegio.nombre} · Matriculados ${periodo!.nombre}`),
      [],
      encabezado("Nivel / ciclo", "Grado", "Sección", "Hombres", "Mujeres", "Total", "Vacantes", "Libres"),
      ...datos.map((s): Row => [
        { value: s.etapa }, { value: s.grado }, { value: s.seccion },
        { value: s.hombres }, { value: s.mujeres }, { value: s.total }, { value: s.vacantes }, { value: Math.max(s.vacantes - s.total, 0) },
      ]),
      [
        { value: "Total", fontWeight: "bold" }, null, null,
        { value: datos.reduce((t, s) => t + s.hombres, 0), fontWeight: "bold" },
        { value: datos.reduce((t, s) => t + s.mujeres, 0), fontWeight: "bold" },
        { value: datos.reduce((t, s) => t + s.total, 0), fontWeight: "bold" },
      ],
    ];
    anchos = [16, 14, 9, 9, 9, 8, 9, 8];
    archivo = `matriculados-${periodo!.nombre}`;
    hoja = "Matriculados";
  } else if (reporte === "morosidad") {
    const datos = await morosidadPorSeccion(sesion.colegio_id, periodo!.id);
    filas = [
      titulo(`${colegio.nombre} · Morosidad por sección (al día de hoy)`),
      [],
      encabezado("Nivel / ciclo", "Grado", "Sección", "Alumnos", "Con deuda", "% morosidad", "Deuda vencida (S/)"),
      ...datos.map((s): Row => [
        { value: s.etapa }, { value: s.grado }, { value: s.seccion },
        { value: s.alumnos }, { value: s.morosos }, { value: s.porcentaje / 100, format: "0%" }, { value: s.deuda_centimos / 100, format: SOLES },
      ]),
      [
        { value: "Total", fontWeight: "bold" }, null, null,
        { value: datos.reduce((t, s) => t + s.alumnos, 0), fontWeight: "bold" },
        { value: datos.reduce((t, s) => t + s.morosos, 0), fontWeight: "bold" },
        null,
        { value: datos.reduce((t, s) => t + s.deuda_centimos, 0) / 100, format: SOLES, fontWeight: "bold" },
      ],
    ];
    anchos = [16, 14, 9, 9, 10, 12, 18];
    archivo = `morosidad-${periodo!.nombre}`;
    hoja = "Morosidad";
  } else if (reporte === "asistencia") {
    const datos = await asistenciaPorSeccion(sesion.colegio_id, periodo!.id, mes);
    filas = [
      titulo(`${colegio.nombre} · Asistencia de ${nombreDelMes(mes)}`),
      [],
      encabezado("Nivel / ciclo", "Grado", "Sección", "Días con lista", "Presente", "Tarde", "Falta", "Justificada", "% asistencia"),
      ...datos.map((s): Row => [
        { value: s.etapa }, { value: s.grado }, { value: s.seccion }, { value: s.dias },
        { value: s.presente }, { value: s.tarde }, { value: s.falta }, { value: s.justificada },
        s.porcentaje === null ? null : { value: s.porcentaje / 100, format: "0%" },
      ]),
    ];
    anchos = [16, 14, 9, 13, 9, 8, 8, 11, 12];
    archivo = `asistencia-${mes}`;
    hoja = "Asistencia";
  } else {
    return new Response("Reporte desconocido", { status: 400 });
  }

  const contenido = await writeExcelFile(filas, { sheet: hoja, columns: anchos.map((width) => ({ width })) }).toBuffer();

  return new Response(new Uint8Array(contenido), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${archivo.replace(/[^\w.-]+/g, "-")}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}