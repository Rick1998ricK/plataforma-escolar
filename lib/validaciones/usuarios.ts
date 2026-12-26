import { z } from "zod";
import { PERMISOS, type Permiso } from "@/lib/auth/permisos";

// Los permisos agrupados por modulo, para mostrarlos ordenados en pantalla
const NOMBRES_GRUPO: Record<string, string> = {
  usuarios: "Usuarios",
  estructura: "Estructura académica",
  matriculas: "Matrículas",
  pagos: "Pagos",
  notas: "Notas",
  asistencia: "Asistencia",
  reportes: "Reportes",
};

export const GRUPOS_PERMISOS = Object.entries(
  (Object.keys(PERMISOS) as Permiso[]).reduce<Record<string, Permiso[]>>((grupos, permiso) => {
    const grupo = permiso.split(".")[0];
    (grupos[grupo] ??= []).push(permiso);
    return grupos;
  }, {}),
).map(([grupo, permisos]) => ({ grupo: NOMBRES_GRUPO[grupo] ?? grupo, permisos }));

const permisoValido = z.enum(Object.keys(PERMISOS) as [Permiso, ...Permiso[]]);

export const esquemaRol = z.object({
  nombre: z.string().trim().min(3, "Mínimo 3 letras").max(40, "Máximo 40 caracteres"),
  descripcion: z.string().trim().max(120, "Máximo 120 caracteres"),
});

export const esquemaPermisosRol = z.object({
  rol_id: z.uuid(),
  permisos: z.array(permisoValido),
});

export const esquemaUsuario = z.object({
  correo: z.email("Correo inválido").trim().toLowerCase(),
  nombres: z.string().trim().min(2, "Escribe los nombres").max(60, "Máximo 60 caracteres"),
  apellidos: z.string().trim().min(2, "Escribe los apellidos").max(60, "Máximo 60 caracteres"),
  contrasena: z
    .string()
    .min(8, "Mínimo 8 caracteres")
    .max(72, "Máximo 72 caracteres")
    .regex(/[A-Za-z]/, "Debe tener al menos una letra")
    .regex(/[0-9]/, "Debe tener al menos un número"),
  roles: z.array(z.uuid()).min(1, "Elige al menos un rol"),
});

export const esquemaRolesUsuario = z.object({
  usuario_id: z.uuid(),
  roles: z.array(z.uuid()).min(1, "Elige al menos un rol"),
});

export type DatosUsuario = z.infer<typeof esquemaUsuario>;

export const esquemaCambioContrasena = z
  .object({
    actual: z.string().min(1, "Escribe tu contraseña actual"),
    nueva: esquemaUsuario.shape.contrasena,
    repetir: z.string(),
  })
  .refine((datos) => datos.nueva === datos.repetir, { message: "Las contraseñas no coinciden", path: ["repetir"] })
  .refine((datos) => datos.nueva !== datos.actual, { message: "Debe ser distinta de la actual", path: ["nueva"] });