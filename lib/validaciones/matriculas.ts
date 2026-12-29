import { z } from "zod";

export const TIPOS_DOCUMENTO = [
  { valor: "dni", texto: "DNI" },
  { valor: "carne_extranjeria", texto: "Carné de extranjería" },
  { valor: "pasaporte", texto: "Pasaporte" },
  { valor: "otro", texto: "Otro" },
];

export const PARENTESCOS = ["Madre", "Padre", "Abuelo(a)", "Tío(a)", "Hermano(a)", "Tutor legal", "Otro"];

const tipoDocumento = z.enum(["dni", "carne_extranjeria", "pasaporte", "otro"], "Elige el tipo de documento");

// El DNI tiene exactamente 8 numeros; los demas documentos, de 4 a 20 letras o numeros
function revisarDocumento(tipo: string, numero: string) {
  if (tipo === "dni") return /^[0-9]{8}$/.test(numero) ? null : "El DNI tiene 8 números";
  return /^[A-Za-z0-9-]{4,20}$/.test(numero) ? null : "Entre 4 y 20 letras o números";
}

const textoObligatorio = (mensaje: string, maximo = 60) =>
  z.string().trim().min(1, mensaje).max(maximo, `Máximo ${maximo} caracteres`);

const textoOpcional = (maximo = 60) => z.string().trim().max(maximo, `Máximo ${maximo} caracteres`);

const telefono = z
  .string()
  .trim()
  .regex(/^$|^[0-9]{6,12}$/, "Solo números, de 6 a 12 dígitos");

// Paso 1: el documento con el que se busca al alumno
export const esquemaDocumento = z
  .object({
    tipo_documento: tipoDocumento,
    numero_documento: z.string().trim().toUpperCase(),
  })
  .superRefine((datos, ctx) => {
    const error = revisarDocumento(datos.tipo_documento, datos.numero_documento);
    if (error) ctx.addIssue({ code: "custom", message: error, path: ["numero_documento"] });
  });

// Siempre obligatorio para matricular
export const esquemaMatricula = esquemaDocumento.and(
  z.object({
    seccion_id: z.uuid("Elige la sección"),
    consentimiento: z.literal("on", "Falta la autorización de datos personales"),
  }),
);

// Solo si el alumno es nuevo
export const esquemaAlumnoNuevo = z.object({
  nombres: textoObligatorio("Escribe los nombres"),
  apellido_paterno: textoObligatorio("Escribe el apellido paterno"),
  apellido_materno: textoOpcional(),
  fecha_nacimiento: z.iso
    .date("Elige la fecha de nacimiento")
    .refine((fecha) => fecha <= new Date().toISOString().slice(0, 10), "La fecha no puede ser futura"),
  sexo: z.enum(["hombre", "mujer"], "Elige una opción"),
  telefono,
  direccion: textoOpcional(120),
});

// Solo si se llena el documento del apoderado (en un CEBA puede no haberlo)
export const esquemaApoderado = z
  .object({
    apoderado_tipo_documento: tipoDocumento,
    apoderado_numero_documento: z.string().trim().toUpperCase(),
    apoderado_nombres: textoObligatorio("Escribe los nombres"),
    apoderado_apellidos: textoObligatorio("Escribe los apellidos"),
    apoderado_telefono: telefono,
    apoderado_correo: z.union([z.literal(""), z.email("Correo inválido")]),
    parentesco: z.enum(PARENTESCOS, "Elige el parentesco"),
  })
  .superRefine((datos, ctx) => {
    const error = revisarDocumento(datos.apoderado_tipo_documento, datos.apoderado_numero_documento);
    if (error) ctx.addIssue({ code: "custom", message: error, path: ["apoderado_numero_documento"] });
  });

export type DatosAlumnoNuevo = z.infer<typeof esquemaAlumnoNuevo>;
export type DatosApoderado = z.infer<typeof esquemaApoderado>;
export type TipoDocumento = z.infer<typeof tipoDocumento>;

//---

const hoy = () => new Date().toISOString().slice(0, 10);

export const esquemaCambioSeccion = z.object({
  matricula_id: z.uuid(),
  seccion_id: z.uuid("Elige la nueva sección"),
});

export const esquemaRetiro = z.object({
  matricula_id: z.uuid(),
  tipo: z.enum(["retirada", "trasladada"], "Elige el tipo de salida"),
  fecha_retiro: z.iso.date("Elige la fecha").refine((fecha) => fecha <= hoy(), "La fecha no puede ser futura"),
  motivo_retiro: z.string().trim().min(3, "Escribe el motivo").max(200, "Máximo 200 caracteres"),
});


// ===== Editar datos, reincorporar y eliminar =====

// Los datos del alumno: las mismas reglas que al matricularlo, mas su codigo SIAGIE
export const esquemaEditarAlumno = esquemaDocumento.and(esquemaAlumnoNuevo).and(
  z.object({
    matricula_id: z.uuid(),
    codigo_estudiante: z
      .string()
      .trim()
      .regex(/^$|^[0-9]{6,20}$/, "Solo números (el código SIAGIE)"),
  }),
);

// Los datos de un apoderado, y su parentesco con ESTE alumno
export const esquemaEditarApoderado = esquemaApoderado.and(
  z.object({ matricula_id: z.uuid(), apoderado_id: z.uuid() }),
);

export const esquemaReincorporar = z.object({
  matricula_id: z.uuid(),
  seccion_id: z.uuid("Elige la sección"),
});

export type DatosEditarAlumno = z.infer<typeof esquemaEditarAlumno>;
export type DatosEditarApoderado = z.infer<typeof esquemaEditarApoderado>;