import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, integer, pgEnum, pgPolicy, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { authenticatedRole, authUsers } from "drizzle-orm/supabase";

// Lee el colegio_id escrito en la pulsera (JWT) de quien hace la consulta
const colegioDelToken = sql`((select auth.jwt()) ->> 'colegio_id')::uuid`;

// Tabla padre: cada fila es una institucion (colegio o CEBA)
export const colegios = pgTable(
  "colegios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nombre: text("nombre").notNull(),
    subdominio: text("subdominio").notNull().unique(),
    logo_url: text("logo_url"),
    color_primario: text("color_primario"),
    activo: boolean("activo").notNull().default(true),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizado_en: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    pgPolicy("colegios_ver_el_propio", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.id} = ${colegioDelToken}`,
    }),
  ],
).enableRLS();

// Ficha de una persona dentro de un colegio
export const usuarios = pgTable(
  "usuarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    auth_id: uuid("auth_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    nombres: text("nombres").notNull(),
    apellidos: text("apellidos").notNull(),
    activo: boolean("activo").notNull().default(true),
    debe_cambiar_contrasena: boolean("debe_cambiar_contrasena").notNull().default(false),
    foto_en: timestamp("foto_en", { withTimezone: true }),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    unique("usuarios_auth_colegio_unico").on(tabla.auth_id, tabla.colegio_id),
    unique("usuarios_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    pgPolicy("usuarios_ver_de_mi_colegio", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken}`,
    }),
  ],
).enableRLS();

// Cargos que define cada colegio (Director, Secretaria, Docente...)
export const roles = pgTable(
  "roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    nombre: text("nombre").notNull(),
    descripcion: text("descripcion"),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    uniqueIndex("roles_colegio_nombre_unico").on(tabla.colegio_id, sql`lower(${tabla.nombre})`),
    pgPolicy("roles_ver_de_mi_colegio", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken}`,
    }),
  ],
).enableRLS();

// Que usuario tiene que cargo
export const usuario_roles = pgTable(
  "usuario_roles",
  {
    usuario_id: uuid("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    rol_id: uuid("rol_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
  },
  (tabla) => [
    primaryKey({ columns: [tabla.usuario_id, tabla.rol_id] }),
    pgPolicy("usuario_roles_ver_de_mi_colegio", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken}`,
    }),
  ],
).enableRLS();

// Que acciones puede hacer cada rol
export const rol_permisos = pgTable(
  "rol_permisos",
  {
    rol_id: uuid("rol_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
    permiso: text("permiso").notNull(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
  },
  (tabla) => [
    primaryKey({ columns: [tabla.rol_id, tabla.permiso] }),
    pgPolicy("rol_permisos_ver_de_mi_colegio", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken}`,
    }),
  ],
).enableRLS();

// ===== Estructura academica =====

// Regla de lectura que se repite en todas las tablas del colegio
const verDeMiColegio = (nombre: string, columna: AnyPgColumn) =>
  pgPolicy(nombre, {
    for: "select",
    to: authenticatedRole,
    using: sql`${columna} = ${colegioDelToken}`,
  });

export const estado_periodo = pgEnum("estado_periodo", ["planificado", "activo", "cerrado"]);
export const modalidad = pgEnum("modalidad", ["ebr", "eba"]);

// Un año lectivo (2027) o un periodo de CEBA (2027-I)
export const periodos_academicos = pgTable(
  "periodos_academicos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    nombre: text("nombre").notNull(),
    fecha_inicio: date("fecha_inicio").notNull(),
    fecha_fin: date("fecha_fin").notNull(),
    estado: estado_periodo("estado").notNull().default("planificado"),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    uniqueIndex("periodos_colegio_nombre_unico").on(tabla.colegio_id, sql`lower(${tabla.nombre})`),
    unique("periodos_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    check("periodos_fechas_validas", sql`${tabla.fecha_fin} > ${tabla.fecha_inicio}`),
    uniqueIndex("periodos_un_solo_activo").on(tabla.colegio_id).where(sql`${tabla.estado} = 'activo'`),
    verDeMiColegio("periodos_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();

// Nivel o ciclo: "Primaria", "Ciclo Avanzado"
export const etapas = pgTable(
  "etapas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    periodo_id: uuid("periodo_id").notNull(),
    nombre: text("nombre").notNull(),
    modalidad: modalidad("modalidad").notNull(),
    orden: integer("orden").notNull().default(0),
  },
  (tabla) => [
    foreignKey({
      name: "etapas_periodo_fk",
      columns: [tabla.periodo_id, tabla.colegio_id],
      foreignColumns: [periodos_academicos.id, periodos_academicos.colegio_id],
    }).onDelete("cascade"),
    uniqueIndex("etapas_periodo_nombre_unico").on(tabla.periodo_id, sql`lower(${tabla.nombre})`),
    unique("etapas_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    verDeMiColegio("etapas_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();

// "3er grado", "1er grado del Ciclo Avanzado"
export const grados = pgTable(
  "grados",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    etapa_id: uuid("etapa_id").notNull(),
    nombre: text("nombre").notNull(),
    orden: integer("orden").notNull().default(0),
  },
  (tabla) => [
    foreignKey({
      name: "grados_etapa_fk",
      columns: [tabla.etapa_id, tabla.colegio_id],
      foreignColumns: [etapas.id, etapas.colegio_id],
    }).onDelete("cascade"),
    uniqueIndex("grados_etapa_nombre_unico").on(tabla.etapa_id, sql`lower(${tabla.nombre})`),
    unique("grados_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    verDeMiColegio("grados_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();

// "A", "B", con sus vacantes
export const secciones = pgTable(
  "secciones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    grado_id: uuid("grado_id").notNull(),
    nombre: text("nombre").notNull(),
    vacantes: integer("vacantes").notNull().default(30),
  },
  (tabla) => [
    foreignKey({
      name: "secciones_grado_fk",
      columns: [tabla.grado_id, tabla.colegio_id],
      foreignColumns: [grados.id, grados.colegio_id],
    }).onDelete("cascade"),
    uniqueIndex("secciones_grado_nombre_unico").on(tabla.grado_id, sql`lower(${tabla.nombre})`),
    unique("secciones_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    check("secciones_vacantes_validas", sql`${tabla.vacantes} >= 0`),
    verDeMiColegio("secciones_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();
// ===== Alumnos y matricula =====

// Ver datos personales exige, ademas de ser del colegio, el permiso matriculas.ver (Ley 29733)
const conPermiso = (permiso: string) => sql`exists (
  select 1 from usuario_roles ur
  join rol_permisos rp on rp.rol_id = ur.rol_id
  where ur.usuario_id = ((select auth.jwt()) ->> 'usuario_id')::uuid
    and rp.permiso = ${sql.raw(`'${permiso}'`)}
)`;

export const tipo_documento = pgEnum("tipo_documento", ["dni", "carne_extranjeria", "pasaporte", "otro"]);
export const sexo = pgEnum("sexo", ["hombre", "mujer"]);
export const estado_matricula = pgEnum("estado_matricula", ["pendiente", "activa", "retirada", "trasladada"]);

// La persona: existe una sola vez, aunque se matricule muchos años
export const alumnos = pgTable(
  "alumnos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    tipo_documento: tipo_documento("tipo_documento").notNull().default("dni"),
    numero_documento: text("numero_documento").notNull(),
    nombres: text("nombres").notNull(),
    apellido_paterno: text("apellido_paterno").notNull(),
    apellido_materno: text("apellido_materno"),
    fecha_nacimiento: date("fecha_nacimiento").notNull(),
    sexo: sexo("sexo").notNull(),
    codigo_estudiante: text("codigo_estudiante"), // codigo SIAGIE, opcional
    direccion: text("direccion"),
    telefono: text("telefono"),
    consentimiento_datos_en: timestamp("consentimiento_datos_en", { withTimezone: true }),
    foto_en: timestamp("foto_en", { withTimezone: true }),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    unique("alumnos_documento_unico").on(tabla.colegio_id, tabla.tipo_documento, tabla.numero_documento),
    unique("alumnos_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    check("alumnos_dni_valido", sql`${tabla.tipo_documento} <> 'dni' or ${tabla.numero_documento} ~ '^[0-9]{8}$'`),
    index("alumnos_apellidos_idx").on(tabla.colegio_id, tabla.apellido_paterno, tabla.apellido_materno),
    pgPolicy("alumnos_ver_con_permiso", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken} and ${conPermiso("matriculas.ver")}`,
    }),
  ],
).enableRLS();

// Padre, madre o tutor. Uno puede tener varios hijos en el colegio
export const apoderados = pgTable(
  "apoderados",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    tipo_documento: tipo_documento("tipo_documento").notNull().default("dni"),
    numero_documento: text("numero_documento").notNull(),
    nombres: text("nombres").notNull(),
    apellidos: text("apellidos").notNull(),
    telefono: text("telefono"),
    correo: text("correo"),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    unique("apoderados_documento_unico").on(tabla.colegio_id, tabla.tipo_documento, tabla.numero_documento),
    unique("apoderados_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    check("apoderados_dni_valido", sql`${tabla.tipo_documento} <> 'dni' or ${tabla.numero_documento} ~ '^[0-9]{8}$'`),
    pgPolicy("apoderados_ver_con_permiso", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken} and ${conPermiso("matriculas.ver")}`,
    }),
  ],
).enableRLS();

// Quien es apoderado de quien
export const alumno_apoderados = pgTable(
  "alumno_apoderados",
  {
    alumno_id: uuid("alumno_id").notNull(),
    apoderado_id: uuid("apoderado_id").notNull(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    parentesco: text("parentesco").notNull(),
    es_principal: boolean("es_principal").notNull().default(false),
  },
  (tabla) => [
    primaryKey({ columns: [tabla.alumno_id, tabla.apoderado_id] }),
    foreignKey({
      name: "alumno_apoderados_alumno_fk",
      columns: [tabla.alumno_id, tabla.colegio_id],
      foreignColumns: [alumnos.id, alumnos.colegio_id],
    }).onDelete("cascade"),
    foreignKey({
      name: "alumno_apoderados_apoderado_fk",
      columns: [tabla.apoderado_id, tabla.colegio_id],
      foreignColumns: [apoderados.id, apoderados.colegio_id],
    }).onDelete("cascade"),
    uniqueIndex("alumno_un_apoderado_principal").on(tabla.alumno_id).where(sql`${tabla.es_principal}`),
    pgPolicy("alumno_apoderados_ver_con_permiso", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken} and ${conPermiso("matriculas.ver")}`,
    }),
  ],
).enableRLS();

// La inscripcion de un alumno en una seccion, en un periodo
export const matriculas = pgTable(
  "matriculas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    alumno_id: uuid("alumno_id").notNull(),
    periodo_id: uuid("periodo_id").notNull(),
    seccion_id: uuid("seccion_id").notNull(),
    estado: estado_matricula("estado").notNull().default("activa"),
    fecha_matricula: date("fecha_matricula").notNull().defaultNow(),
    fecha_retiro: date("fecha_retiro"),
    motivo_retiro: text("motivo_retiro"),
    registrado_por: uuid("registrado_por").references(() => usuarios.id),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    foreignKey({
      name: "matriculas_alumno_fk",
      columns: [tabla.alumno_id, tabla.colegio_id],
      foreignColumns: [alumnos.id, alumnos.colegio_id],
    }),
    foreignKey({
      name: "matriculas_periodo_fk",
      columns: [tabla.periodo_id, tabla.colegio_id],
      foreignColumns: [periodos_academicos.id, periodos_academicos.colegio_id],
    }),
    foreignKey({
      name: "matriculas_seccion_fk",
      columns: [tabla.seccion_id, tabla.colegio_id],
      foreignColumns: [secciones.id, secciones.colegio_id],
    }),
    unique("matriculas_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    uniqueIndex("matriculas_una_vigente_por_periodo")
      .on(tabla.alumno_id, tabla.periodo_id)
      .where(sql`${tabla.estado} in ('pendiente', 'activa')`),
    check("matriculas_retiro_con_fecha", sql`${tabla.estado} not in ('retirada', 'trasladada') or ${tabla.fecha_retiro} is not null`),
    index("matriculas_seccion_idx").on(tabla.seccion_id),
    index("matriculas_periodo_idx").on(tabla.periodo_id),
    pgPolicy("matriculas_ver_con_permiso", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken} and ${conPermiso("matriculas.ver")}`,
    }),
  ],
).enableRLS();

// ===== Pagos =====
// Los montos se guardan en CENTIMOS (enteros): S/ 350.00 se guarda como 35000.

export const tipo_concepto = pgEnum("tipo_concepto", ["matricula", "pension", "otro"]);
export const metodo_pago = pgEnum("metodo_pago", ["efectivo", "transferencia", "yape", "plin", "tarjeta", "otro"]);

// Lo que el colegio cobra en un periodo: "Matrícula 2027", "Pensión marzo"...
export const conceptos_pago = pgTable(
  "conceptos_pago",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    periodo_id: uuid("periodo_id").notNull(),
    etapa_id: uuid("etapa_id"), // vacio = aplica a todas las etapas
    nombre: text("nombre").notNull(),
    tipo: tipo_concepto("tipo").notNull(),
    monto_centimos: integer("monto_centimos").notNull(),
    fecha_vencimiento: date("fecha_vencimiento").notNull(),
    orden: integer("orden").notNull().default(0),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    foreignKey({
      name: "conceptos_periodo_fk",
      columns: [tabla.periodo_id, tabla.colegio_id],
      foreignColumns: [periodos_academicos.id, periodos_academicos.colegio_id],
    }),
    foreignKey({
      name: "conceptos_etapa_fk",
      columns: [tabla.etapa_id, tabla.colegio_id],
      foreignColumns: [etapas.id, etapas.colegio_id],
    }),
    unique("conceptos_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    check("conceptos_monto_valido", sql`${tabla.monto_centimos} > 0`),
    index("conceptos_periodo_idx").on(tabla.periodo_id),
    verDeMiColegio("conceptos_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();

// La deuda de un alumno por un concepto: "Ana debe la pensión de marzo"
export const cuotas = pgTable(
  "cuotas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    matricula_id: uuid("matricula_id").notNull(),
    concepto_id: uuid("concepto_id").notNull(),
    monto_centimos: integer("monto_centimos").notNull(),
    descuento_centimos: integer("descuento_centimos").notNull().default(0),
    motivo_descuento: text("motivo_descuento"),
    fecha_vencimiento: date("fecha_vencimiento").notNull(),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    foreignKey({
      name: "cuotas_matricula_fk",
      columns: [tabla.matricula_id, tabla.colegio_id],
      foreignColumns: [matriculas.id, matriculas.colegio_id],
    }),
    foreignKey({
      name: "cuotas_concepto_fk",
      columns: [tabla.concepto_id, tabla.colegio_id],
      foreignColumns: [conceptos_pago.id, conceptos_pago.colegio_id],
    }),
    unique("cuotas_matricula_concepto_unico").on(tabla.matricula_id, tabla.concepto_id),
    unique("cuotas_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    check("cuotas_monto_valido", sql`${tabla.monto_centimos} > 0`),
    check(
      "cuotas_descuento_valido",
      sql`${tabla.descuento_centimos} >= 0 and ${tabla.descuento_centimos} <= ${tabla.monto_centimos}`,
    ),
    check("cuotas_descuento_con_motivo", sql`${tabla.descuento_centimos} = 0 or ${tabla.motivo_descuento} is not null`),
    index("cuotas_matricula_idx").on(tabla.matricula_id),
    index("cuotas_vencimiento_idx").on(tabla.colegio_id, tabla.fecha_vencimiento),
    pgPolicy("cuotas_ver_con_permiso", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken} and ${conPermiso("pagos.ver")}`,
    }),
  ],
).enableRLS();

// Numero correlativo de recibos por colegio y serie: R001-000001, R001-000002...
export const correlativos = pgTable(
  "correlativos",
  {
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    serie: text("serie").notNull(),
    ultimo_numero: integer("ultimo_numero").notNull().default(0),
  },
  (tabla) => [
    primaryKey({ columns: [tabla.colegio_id, tabla.serie] }),
    verDeMiColegio("correlativos_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();

// Cada cobro. Nunca se borra: si hubo un error, se ANULA con motivo.
export const pagos = pgTable(
  "pagos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    cuota_id: uuid("cuota_id").notNull(),
    monto_centimos: integer("monto_centimos").notNull(),
    fecha_pago: date("fecha_pago").notNull(),
    metodo: metodo_pago("metodo").notNull(),
    numero_operacion: text("numero_operacion"),
    serie: text("serie").notNull(),
    numero: integer("numero").notNull(),
    registrado_por: uuid("registrado_por").references(() => usuarios.id),
    anulado: boolean("anulado").notNull().default(false),
    motivo_anulacion: text("motivo_anulacion"),
    anulado_por: uuid("anulado_por").references(() => usuarios.id),
    anulado_en: timestamp("anulado_en", { withTimezone: true }),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    foreignKey({
      name: "pagos_cuota_fk",
      columns: [tabla.cuota_id, tabla.colegio_id],
      foreignColumns: [cuotas.id, cuotas.colegio_id],
    }),
    unique("pagos_recibo_unico").on(tabla.colegio_id, tabla.serie, tabla.numero),
    check("pagos_monto_valido", sql`${tabla.monto_centimos} > 0`),
    check(
      "pagos_anulacion_completa",
      sql`not ${tabla.anulado} or (${tabla.motivo_anulacion} is not null and ${tabla.anulado_en} is not null)`,
    ),
    index("pagos_cuota_idx").on(tabla.cuota_id),
    index("pagos_fecha_idx").on(tabla.colegio_id, tabla.fecha_pago),
    pgPolicy("pagos_ver_con_permiso", {
      for: "select",
      to: authenticatedRole,
      using: sql`${tabla.colegio_id} = ${colegioDelToken} and ${conPermiso("pagos.ver")}`,
    }),
  ],
).enableRLS();

// ===== Notas =====

export const estado_evaluacion = pgEnum("estado_evaluacion", ["abierto", "cerrado"]);
export const calificativo = pgEnum("calificativo", ["AD", "A", "B", "C"]);

// Bimestres, trimestres o los periodos de un CEBA: cada etapa tiene los suyos
export const periodos_evaluacion = pgTable(
  "periodos_evaluacion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    etapa_id: uuid("etapa_id").notNull(),
    nombre: text("nombre").notNull(),
    orden: integer("orden").notNull(),
    fecha_inicio: date("fecha_inicio").notNull(),
    fecha_fin: date("fecha_fin").notNull(),
    estado: estado_evaluacion("estado").notNull().default("abierto"),
  },
  (tabla) => [
    foreignKey({
      name: "periodos_evaluacion_etapa_fk",
      columns: [tabla.etapa_id, tabla.colegio_id],
      foreignColumns: [etapas.id, etapas.colegio_id],
    }).onDelete("cascade"),
    uniqueIndex("periodos_evaluacion_etapa_nombre_unico").on(tabla.etapa_id, sql`lower(${tabla.nombre})`),
    unique("periodos_evaluacion_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    check("periodos_evaluacion_fechas_validas", sql`${tabla.fecha_fin} > ${tabla.fecha_inicio}`),
    verDeMiColegio("periodos_evaluacion_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();

// Matematica, Comunicacion... cada etapa tiene sus areas (Primaria no tiene las mismas que un CEBA)
export const areas = pgTable(
  "areas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    etapa_id: uuid("etapa_id").notNull(),
    nombre: text("nombre").notNull(),
    orden: integer("orden").notNull().default(0),
  },
  (tabla) => [
    foreignKey({
      name: "areas_etapa_fk",
      columns: [tabla.etapa_id, tabla.colegio_id],
      foreignColumns: [etapas.id, etapas.colegio_id],
    }).onDelete("cascade"),
    uniqueIndex("areas_etapa_nombre_unico").on(tabla.etapa_id, sql`lower(${tabla.nombre})`),
    unique("areas_id_colegio_unico").on(tabla.id, tabla.colegio_id),
    verDeMiColegio("areas_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();

// Que docente ensena que area en que seccion
export const asignaciones = pgTable(
  "asignaciones",
  {
    area_id: uuid("area_id").notNull(),
    seccion_id: uuid("seccion_id").notNull(),
    usuario_id: uuid("usuario_id").notNull(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
  },
  (tabla) => [
    primaryKey({ columns: [tabla.area_id, tabla.seccion_id, tabla.usuario_id] }),
    foreignKey({
      name: "asignaciones_area_fk",
      columns: [tabla.area_id, tabla.colegio_id],
      foreignColumns: [areas.id, areas.colegio_id],
    }).onDelete("cascade"),
    foreignKey({
      name: "asignaciones_seccion_fk",
      columns: [tabla.seccion_id, tabla.colegio_id],
      foreignColumns: [secciones.id, secciones.colegio_id],
    }).onDelete("cascade"),
    foreignKey({
      name: "asignaciones_usuario_fk",
      columns: [tabla.usuario_id, tabla.colegio_id],
      foreignColumns: [usuarios.id, usuarios.colegio_id],
    }).onDelete("cascade"),
    index("asignaciones_usuario_idx").on(tabla.usuario_id),
    verDeMiColegio("asignaciones_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();

// La nota de un alumno en un area, en un periodo de evaluacion
export const notas = pgTable(
  "notas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    matricula_id: uuid("matricula_id").notNull(),
    area_id: uuid("area_id").notNull(),
    periodo_evaluacion_id: uuid("periodo_evaluacion_id").notNull(),
    calificativo: calificativo("calificativo").notNull(),
    conclusion: text("conclusion"), // conclusion descriptiva del CNEB
    registrado_por: uuid("registrado_por").references(() => usuarios.id),
    actualizado_en: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    foreignKey({
      name: "notas_matricula_fk",
      columns: [tabla.matricula_id, tabla.colegio_id],
      foreignColumns: [matriculas.id, matriculas.colegio_id],
    }),
    foreignKey({
      name: "notas_area_fk",
      columns: [tabla.area_id, tabla.colegio_id],
      foreignColumns: [areas.id, areas.colegio_id],
    }),
    foreignKey({
      name: "notas_periodo_evaluacion_fk",
      columns: [tabla.periodo_evaluacion_id, tabla.colegio_id],
      foreignColumns: [periodos_evaluacion.id, periodos_evaluacion.colegio_id],
    }),
    unique("notas_una_por_area_y_periodo").on(tabla.matricula_id, tabla.area_id, tabla.periodo_evaluacion_id),
    index("notas_area_periodo_idx").on(tabla.area_id, tabla.periodo_evaluacion_id),
    verDeMiColegio("notas_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();


// ===== Asistencia =====

export const estado_asistencia = pgEnum("estado_asistencia", ["presente", "tarde", "falta", "justificada"]);

// La asistencia de un alumno (su matricula) en un dia
export const asistencias = pgTable(
  "asistencias",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    colegio_id: uuid("colegio_id").notNull().references(() => colegios.id),
    matricula_id: uuid("matricula_id").notNull(),
    fecha: date("fecha").notNull(),
    estado: estado_asistencia("estado").notNull(),
    observacion: text("observacion"), // por ejemplo, el motivo de la justificacion
    registrado_por: uuid("registrado_por").references(() => usuarios.id),
    actualizado_en: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [
    foreignKey({
      name: "asistencias_matricula_fk",
      columns: [tabla.matricula_id, tabla.colegio_id],
      foreignColumns: [matriculas.id, matriculas.colegio_id],
    }),
    unique("asistencias_una_por_dia").on(tabla.matricula_id, tabla.fecha),
    index("asistencias_colegio_fecha_idx").on(tabla.colegio_id, tabla.fecha),
    verDeMiColegio("asistencias_ver_de_mi_colegio", tabla.colegio_id),
  ],
).enableRLS();