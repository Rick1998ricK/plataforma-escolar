CREATE TYPE "public"."calificativo" AS ENUM('AD', 'A', 'B', 'C');--> statement-breakpoint
CREATE TYPE "public"."estado_evaluacion" AS ENUM('abierto', 'cerrado');--> statement-breakpoint
CREATE TABLE "areas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"etapa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "areas_etapa_nombre_unico" UNIQUE("etapa_id","nombre"),
	CONSTRAINT "areas_id_colegio_unico" UNIQUE("id","colegio_id")
);
--> statement-breakpoint
ALTER TABLE "areas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "asignaciones" (
	"area_id" uuid NOT NULL,
	"seccion_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"colegio_id" uuid NOT NULL,
	CONSTRAINT "asignaciones_area_id_seccion_id_usuario_id_pk" PRIMARY KEY("area_id","seccion_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "asignaciones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"matricula_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	"periodo_evaluacion_id" uuid NOT NULL,
	"calificativo" "calificativo" NOT NULL,
	"conclusion" text,
	"registrado_por" uuid,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notas_una_por_area_y_periodo" UNIQUE("matricula_id","area_id","periodo_evaluacion_id")
);
--> statement-breakpoint
ALTER TABLE "notas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "periodos_evaluacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"etapa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"orden" integer NOT NULL,
	"fecha_inicio" date NOT NULL,
	"fecha_fin" date NOT NULL,
	"estado" "estado_evaluacion" DEFAULT 'abierto' NOT NULL,
	CONSTRAINT "periodos_evaluacion_etapa_nombre_unico" UNIQUE("etapa_id","nombre"),
	CONSTRAINT "periodos_evaluacion_id_colegio_unico" UNIQUE("id","colegio_id"),
	CONSTRAINT "periodos_evaluacion_fechas_validas" CHECK ("periodos_evaluacion"."fecha_fin" > "periodos_evaluacion"."fecha_inicio")
);
--> statement-breakpoint
ALTER TABLE "periodos_evaluacion" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_etapa_fk" FOREIGN KEY ("etapa_id","colegio_id") REFERENCES "public"."etapas"("id","colegio_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asignaciones" ADD CONSTRAINT "asignaciones_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asignaciones" ADD CONSTRAINT "asignaciones_area_fk" FOREIGN KEY ("area_id","colegio_id") REFERENCES "public"."areas"("id","colegio_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asignaciones" ADD CONSTRAINT "asignaciones_seccion_fk" FOREIGN KEY ("seccion_id","colegio_id") REFERENCES "public"."secciones"("id","colegio_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asignaciones" ADD CONSTRAINT "asignaciones_usuario_fk" FOREIGN KEY ("usuario_id","colegio_id") REFERENCES "public"."usuarios"("id","colegio_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas" ADD CONSTRAINT "notas_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas" ADD CONSTRAINT "notas_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas" ADD CONSTRAINT "notas_matricula_fk" FOREIGN KEY ("matricula_id","colegio_id") REFERENCES "public"."matriculas"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas" ADD CONSTRAINT "notas_area_fk" FOREIGN KEY ("area_id","colegio_id") REFERENCES "public"."areas"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas" ADD CONSTRAINT "notas_periodo_evaluacion_fk" FOREIGN KEY ("periodo_evaluacion_id","colegio_id") REFERENCES "public"."periodos_evaluacion"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periodos_evaluacion" ADD CONSTRAINT "periodos_evaluacion_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periodos_evaluacion" ADD CONSTRAINT "periodos_evaluacion_etapa_fk" FOREIGN KEY ("etapa_id","colegio_id") REFERENCES "public"."etapas"("id","colegio_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asignaciones_usuario_idx" ON "asignaciones" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "notas_area_periodo_idx" ON "notas" USING btree ("area_id","periodo_evaluacion_id");--> statement-breakpoint
CREATE POLICY "areas_ver_de_mi_colegio" ON "areas" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("areas"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid);--> statement-breakpoint
CREATE POLICY "asignaciones_ver_de_mi_colegio" ON "asignaciones" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("asignaciones"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid);--> statement-breakpoint
CREATE POLICY "notas_ver_de_mi_colegio" ON "notas" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("notas"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid);--> statement-breakpoint
CREATE POLICY "periodos_evaluacion_ver_de_mi_colegio" ON "periodos_evaluacion" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("periodos_evaluacion"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid);