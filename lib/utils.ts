export { cn } from "cn"
export function obtenerIniciales(texto: string) {
  const palabras = texto.split(" ").filter((palabra) => palabra.length > 2);
  return (palabras.length ? palabras : [texto])
    .slice(-2)
    .map((palabra) => palabra[0])
    .join("")
    .toUpperCase();
}

export function formatearFecha(fecha: string) {
  return new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${fecha}T00:00:00Z`),
  );
}

// Edad cumplida a hoy, a partir de "2015-06-20"
export function calcularEdad(fechaNacimiento: string) {
  const hoy = new Date();
  const [anio, mes, dia] = fechaNacimiento.split("-").map(Number);
  let edad = hoy.getFullYear() - anio;
  if (hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia)) edad--;
  return edad;
}
// Fecha de hoy en Lima, como "2027-03-15" (el servidor trabaja en hora universal)
export function hoyLima() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
}