// El dinero viaja por el sistema en CENTIMOS (enteros) y solo se convierte
// a soles para mostrarlo o cuando la persona lo escribe.

// "350" -> 35000 | "350.5" -> 35050 | "350,50" -> 35050 | texto invalido -> null
export function aCentimos(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^[0-9]{1,6}(\.[0-9]{1,2})?$/.test(limpio)) return null;
  const [soles, centimos = ""] = limpio.split(".");
  return Number(soles) * 100 + Number(centimos.padEnd(2, "0"));
}

// 35050 -> "S/ 350.50"
export function formatearSoles(centimos: number) {
  return new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(centimos / 100);
}

// 35050 -> "350.50" (para volver a llenar un campo)
export function centimosATexto(centimos: number) {
  return (centimos / 100).toFixed(2);
}
// ("R001", 15) -> "R001-000015"
export function formatearRecibo(serie: string, numero: number) {
  return `${serie}-${String(numero).padStart(6, "0")}`;
}