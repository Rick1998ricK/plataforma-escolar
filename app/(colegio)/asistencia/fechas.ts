// Ayudas para movernos entre dias con fechas "2027-03-15" (sin horas, sin zona)

export function sumarDias(fecha: string, dias: number) {
  const dia = new Date(`${fecha}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

// "lunes, 15 de marzo de 2027"
export function fechaLarga(fecha: string) {
  return new Intl.DateTimeFormat("es-PE", { dateStyle: "full", timeZone: "UTC" }).format(new Date(`${fecha}T00:00:00Z`));
}