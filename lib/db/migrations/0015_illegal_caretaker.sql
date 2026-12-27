CREATE TYPE "public"."estado_asistencia" AS ENUM('presente', 'tarde', 'falta', 'justificada');--> statement-breakpoint
CREATE TABLE "asistencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"matricula_id" uuid NOT NULL,
	"fecha" date NOT NULL,
	"estado" "estado_asistencia" NOT NULL,
	"observacion" text,
	"registrado_por" uuid,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asistencias_una_por_dia" UNIQUE("matricula_id","fecha")
);
--> statement-breakpoint
ALTER TABLE "asistencias" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_matricula_fk" FOREIGN KEY ("matricula_id","colegio_id") REFERENCES "public"."matriculas"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asistencias_colegio_fecha_idx" ON "asistencias" USING btree ("colegio_id","fecha");--> statement-breakpoint
CREATE POLICY "asistencias_ver_de_mi_colegio" ON "asistencias" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("asistencias"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid);