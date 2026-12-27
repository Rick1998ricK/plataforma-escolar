import { z } from "zod";
import { hoyLima } from "@/lib/utils";

export const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"];

// "2027-03" -> "marzo de 2027"
export function nombreDelMes(mes: string) {
  return new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-01T00:00:00Z`));
}

// "2027-03" + 1 -> "2027-04"
export function moverMes(mes: string, cuantos: number) {
  const [anio, numero] = mes.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, numero - 1 + cuantos, 1));
  return fecha.toISOString().slice(0, 7);
}

const esquema = z.object({
  anio: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined),
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional().catch(undefined),
});

// Lee ?anio=2027&mes=2027-03 de la direccion; si faltan o estan mal, usa los de hoy
export function leerParametros(entrada: { anio?: string | null; mes?: string | null }) {
  const hoy = hoyLima();
  const { anio, mes } = esquema.parse({ anio: entrada.anio ?? undefined, mes: entrada.mes ?? undefined });
  return { anio: anio ?? Number(hoy.slice(0, 4)), mes: mes ?? hoy.slice(0, 7), mesActual: hoy.slice(0, 7), anioActual: Number(hoy.slice(0, 4)) };
}