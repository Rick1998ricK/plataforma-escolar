import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { alumnos, usuarios } from "@/lib/db/schema";
import { crearClienteAdmin } from "@/lib/supabase/admin";

// Las fotos viven en Supabase Storage, en un "cajon" PRIVADO llamado "fotos":
//   fotos/<colegio_id>/alumnos/<alumno_id>
//   fotos/<colegio_id>/usuarios/<usuario_id>
// Solo el servidor (con la llave secreta) sube o lee. El navegador recibe un enlace
// temporal que vence en una hora: si alguien lo copia, deja de servir.

const CAJON = "fotos";
const TAMANO_MAXIMO = 1024 * 1024; // 1 MB (el navegador ya la achica a ~50 KB)
const DURACION_ENLACE = 60 * 60; // 1 hora, en segundos

export type TipoFoto = "alumnos" | "usuarios";

export class ErrorFoto extends Error {}

const ruta = (colegio_id: string, tipo: TipoFoto, id: string) => `${colegio_id}/${tipo}/${id}`;

// ¿Es de verdad una imagen? Se miran los primeros bytes del archivo
// (el nombre o el tipo que dice el navegador se pueden falsificar)
function tipoReal(bytes: Uint8Array): "image/webp" | "image/jpeg" | "image/png" | null {
  const texto = (inicio: number, fin: number) => String.fromCharCode(...bytes.slice(inicio, fin));
  if (texto(0, 4) === "RIFF" && texto(8, 12) === "WEBP") return "image/webp";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && texto(1, 4) === "PNG") return "image/png";
  return null;
}

// Revisa el archivo que llego en un formulario. Devuelve null si no se eligio ninguno.
export async function leerFoto(archivo: FormDataEntryValue | null) {
  if (!(archivo instanceof File) || archivo.size === 0) return null;
  if (archivo.size > TAMANO_MAXIMO) throw new ErrorFoto("La foto pesa más de 1 MB. Elige otra.");
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorFoto("El archivo no es una imagen (JPG, PNG o WEBP).");
  return { bytes, tipo };
}

type Foto = NonNullable<Awaited<ReturnType<typeof leerFoto>>>;

async function subir(colegio_id: string, tipo: TipoFoto, id: string, foto: Foto) {
  const { error } = await crearClienteAdmin()
    .storage.from(CAJON)
    .upload(ruta(colegio_id, tipo, id), foto.bytes, { contentType: foto.tipo, upsert: true });
  if (error) throw new ErrorFoto(`No se pudo guardar la foto: ${error.message}`);
}

// Tambien se usa al eliminar a una persona: su foto no se queda guardada sin motivo
export async function borrarArchivoFoto(colegio_id: string, tipo: TipoFoto, id: string) {
  await borrar(colegio_id, tipo, id);
}

async function borrar(colegio_id: string, tipo: TipoFoto, id: string) {
  // Si no existia, no pasa nada
  await crearClienteAdmin().storage.from(CAJON).remove([ruta(colegio_id, tipo, id)]);
}

// ===== Alumnos =====

export async function guardarFotoAlumno(colegio_id: string, alumno_id: string, foto: Foto) {
  const [alumno] = await db
    .select({ id: alumnos.id })
    .from(alumnos)
    .where(and(eq(alumnos.id, alumno_id), eq(alumnos.colegio_id, colegio_id)));
  if (!alumno) throw new ErrorFoto("No encontramos ese alumno.");

  await subir(colegio_id, "alumnos", alumno_id, foto);
  await db.update(alumnos).set({ foto_en: new Date() }).where(eq(alumnos.id, alumno_id));
}

export async function quitarFotoAlumno(colegio_id: string, alumno_id: string) {
  const cambiados = await db
    .update(alumnos)
    .set({ foto_en: null })
    .where(and(eq(alumnos.id, alumno_id), eq(alumnos.colegio_id, colegio_id)))
    .returning({ id: alumnos.id });
  if (cambiados.length === 0) throw new ErrorFoto("No encontramos ese alumno.");
  await borrar(colegio_id, "alumnos", alumno_id);
}

// ===== Usuarios =====

export async function guardarFotoUsuario(colegio_id: string, usuario_id: string, foto: Foto) {
  const [usuario] = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(and(eq(usuarios.id, usuario_id), eq(usuarios.colegio_id, colegio_id)));
  if (!usuario) throw new ErrorFoto("No encontramos ese usuario.");

  await subir(colegio_id, "usuarios", usuario_id, foto);
  await db.update(usuarios).set({ foto_en: new Date() }).where(eq(usuarios.id, usuario_id));
}

export async function quitarFotoUsuario(colegio_id: string, usuario_id: string) {
  const cambiados = await db
    .update(usuarios)
    .set({ foto_en: null })
    .where(and(eq(usuarios.id, usuario_id), eq(usuarios.colegio_id, colegio_id)))
    .returning({ id: usuarios.id });
  if (cambiados.length === 0) throw new ErrorFoto("No encontramos ese usuario.");
  await borrar(colegio_id, "usuarios", usuario_id);
}

// ===== Ver =====

// Enlaces temporales para varias personas de una vez (una sola llamada a Storage).
// Devuelve un mapa id -> enlace; quien no tiene foto, no aparece.
export async function enlacesDeFotos(colegio_id: string, tipo: TipoFoto, personas: { id: string; foto_en: Date | null }[]) {
  const conFoto = personas.filter((persona) => persona.foto_en);
  const enlaces = new Map<string, string>();
  if (conFoto.length === 0) return enlaces;

  const { data, error } = await crearClienteAdmin()
    .storage.from(CAJON)
    .createSignedUrls(
      conFoto.map((persona) => ruta(colegio_id, tipo, persona.id)),
      DURACION_ENLACE,
    );
  if (error || !data) return enlaces; // sin foto antes que romper la pagina

  data.forEach((fila, indice) => {
    if (fila.signedUrl) enlaces.set(conFoto[indice].id, fila.signedUrl);
  });
  return enlaces;
}

export async function enlaceDeFoto(colegio_id: string, tipo: TipoFoto, id: string, foto_en: Date | null) {
  return (await enlacesDeFotos(colegio_id, tipo, [{ id, foto_en }])).get(id) ?? null;
}