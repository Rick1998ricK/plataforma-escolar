CREATE TYPE "public"."estado_matricula" AS ENUM('pendiente', 'activa', 'retirada', 'trasladada');--> statement-breakpoint
CREATE TYPE "public"."sexo" AS ENUM('hombre', 'mujer');--> statement-breakpoint
CREATE TYPE "public"."tipo_documento" AS ENUM('dni', 'carne_extranjeria', 'pasaporte', 'otro');--> statement-breakpoint
CREATE TABLE "alumno_apoderados" (
	"alumno_id" uuid NOT NULL,
	"apoderado_id" uuid NOT NULL,
	"colegio_id" uuid NOT NULL,
	"parentesco" text NOT NULL,
	"es_principal" boolean DEFAULT false NOT NULL,
	CONSTRAINT "alumno_apoderados_alumno_id_apoderado_id_pk" PRIMARY KEY("alumno_id","apoderado_id")
);
--> statement-breakpoint
ALTER TABLE "alumno_apoderados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "alumnos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"tipo_documento" "tipo_documento" DEFAULT 'dni' NOT NULL,
	"numero_documento" text NOT NULL,
	"nombres" text NOT NULL,
	"apellido_paterno" text NOT NULL,
	"apellido_materno" text,
	"fecha_nacimiento" date NOT NULL,
	"sexo" "sexo" NOT NULL,
	"codigo_estudiante" text,
	"direccion" text,
	"telefono" text,
	"consentimiento_datos_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alumnos_documento_unico" UNIQUE("colegio_id","tipo_documento","numero_documento"),
	CONSTRAINT "alumnos_id_colegio_unico" UNIQUE("id","colegio_id"),
	CONSTRAINT "alumnos_dni_valido" CHECK ("alumnos"."tipo_documento" <> 'dni' or "alumnos"."numero_documento" ~ '^[0-9]{8}$')
);
--> statement-breakpoint
ALTER TABLE "alumnos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "apoderados" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"tipo_documento" "tipo_documento" DEFAULT 'dni' NOT NULL,
	"numero_documento" text NOT NULL,
	"nombres" text NOT NULL,
	"apellidos" text NOT NULL,
	"telefono" text,
	"correo" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "apoderados_documento_unico" UNIQUE("colegio_id","tipo_documento","numero_documento"),
	CONSTRAINT "apoderados_id_colegio_unico" UNIQUE("id","colegio_id"),
	CONSTRAINT "apoderados_dni_valido" CHECK ("apoderados"."tipo_documento" <> 'dni' or "apoderados"."numero_documento" ~ '^[0-9]{8}$')
);
--> statement-breakpoint
ALTER TABLE "apoderados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "matriculas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"alumno_id" uuid NOT NULL,
	"periodo_id" uuid NOT NULL,
	"seccion_id" uuid NOT NULL,
	"estado" "estado_matricula" DEFAULT 'activa' NOT NULL,
	"fecha_matricula" date DEFAULT now() NOT NULL,
	"fecha_retiro" date,
	"motivo_retiro" text,
	"registrado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matriculas_retiro_con_fecha" CHECK ("matriculas"."estado" not in ('retirada', 'trasladada') or "matriculas"."fecha_retiro" is not null)
);
--> statement-breakpoint
ALTER TABLE "matriculas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "alumno_apoderados" ADD CONSTRAINT "alumno_apoderados_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alumno_apoderados" ADD CONSTRAINT "alumno_apoderados_alumno_fk" FOREIGN KEY ("alumno_id","colegio_id") REFERENCES "public"."alumnos"("id","colegio_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alumno_apoderados" ADD CONSTRAINT "alumno_apoderados_apoderado_fk" FOREIGN KEY ("apoderado_id","colegio_id") REFERENCES "public"."apoderados"("id","colegio_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alumnos" ADD CONSTRAINT "alumnos_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apoderados" ADD CONSTRAINT "apoderados_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_alumno_fk" FOREIGN KEY ("alumno_id","colegio_id") REFERENCES "public"."alumnos"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_periodo_fk" FOREIGN KEY ("periodo_id","colegio_id") REFERENCES "public"."periodos_academicos"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_seccion_fk" FOREIGN KEY ("seccion_id","colegio_id") REFERENCES "public"."secciones"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "alumno_un_apoderado_principal" ON "alumno_apoderados" USING btree ("alumno_id") WHERE "alumno_apoderados"."es_principal";--> statement-breakpoint
CREATE INDEX "alumnos_apellidos_idx" ON "alumnos" USING btree ("colegio_id","apellido_paterno","apellido_materno");--> statement-breakpoint
CREATE UNIQUE INDEX "matriculas_una_vigente_por_periodo" ON "matriculas" USING btree ("alumno_id","periodo_id") WHERE "matriculas"."estado" in ('pendiente', 'activa');--> statement-breakpoint
CREATE INDEX "matriculas_seccion_idx" ON "matriculas" USING btree ("seccion_id");--> statement-breakpoint
CREATE INDEX "matriculas_periodo_idx" ON "matriculas" USING btree ("periodo_id");--> statement-breakpoint
CREATE POLICY "alumno_apoderados_ver_con_permiso" ON "alumno_apoderados" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("alumno_apoderados"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid and exists (
  select 1 from usuario_roles ur
  join rol_permisos rp on rp.rol_id = ur.rol_id
  where ur.usuario_id = ((select auth.jwt()) ->> 'usuario_id')::uuid
    and rp.permiso = 'matriculas.ver'
));--> statement-breakpoint
CREATE POLICY "alumnos_ver_con_permiso" ON "alumnos" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("alumnos"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid and exists (
  select 1 from usuario_roles ur
  join rol_permisos rp on rp.rol_id = ur.rol_id
  where ur.usuario_id = ((select auth.jwt()) ->> 'usuario_id')::uuid
    and rp.permiso = 'matriculas.ver'
));--> statement-breakpoint
CREATE POLICY "apoderados_ver_con_permiso" ON "apoderados" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("apoderados"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid and exists (
  select 1 from usuario_roles ur
  join rol_permisos rp on rp.rol_id = ur.rol_id
  where ur.usuario_id = ((select auth.jwt()) ->> 'usuario_id')::uuid
    and rp.permiso = 'matriculas.ver'
));--> statement-breakpoint
CREATE POLICY "matriculas_ver_con_permiso" ON "matriculas" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("matriculas"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid and exists (
  select 1 from usuario_roles ur
  join rol_permisos rp on rp.rol_id = ur.rol_id
  where ur.usuario_id = ((select auth.jwt()) ->> 'usuario_id')::uuid
    and rp.permiso = 'matriculas.ver'
));