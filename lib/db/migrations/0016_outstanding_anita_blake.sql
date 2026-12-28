ALTER TABLE "areas" DROP CONSTRAINT "areas_etapa_nombre_unico";--> statement-breakpoint
ALTER TABLE "etapas" DROP CONSTRAINT "etapas_periodo_nombre_unico";--> statement-breakpoint
ALTER TABLE "grados" DROP CONSTRAINT "grados_etapa_nombre_unico";--> statement-breakpoint
ALTER TABLE "periodos_academicos" DROP CONSTRAINT "periodos_colegio_nombre_unico";--> statement-breakpoint
ALTER TABLE "periodos_evaluacion" DROP CONSTRAINT "periodos_evaluacion_etapa_nombre_unico";--> statement-breakpoint
ALTER TABLE "roles" DROP CONSTRAINT "roles_colegio_nombre_unico";--> statement-breakpoint
ALTER TABLE "secciones" DROP CONSTRAINT "secciones_grado_nombre_unico";--> statement-breakpoint
CREATE UNIQUE INDEX "areas_etapa_nombre_unico" ON "areas" USING btree ("etapa_id",lower("nombre"));--> statement-breakpoint
CREATE UNIQUE INDEX "etapas_periodo_nombre_unico" ON "etapas" USING btree ("periodo_id",lower("nombre"));--> statement-breakpoint
CREATE UNIQUE INDEX "grados_etapa_nombre_unico" ON "grados" USING btree ("etapa_id",lower("nombre"));--> statement-breakpoint
CREATE UNIQUE INDEX "periodos_colegio_nombre_unico" ON "periodos_academicos" USING btree ("colegio_id",lower("nombre"));--> statement-breakpoint
CREATE UNIQUE INDEX "periodos_evaluacion_etapa_nombre_unico" ON "periodos_evaluacion" USING btree ("etapa_id",lower("nombre"));--> statement-breakpoint
CREATE UNIQUE INDEX "roles_colegio_nombre_unico" ON "roles" USING btree ("colegio_id",lower("nombre"));--> statement-breakpoint
CREATE UNIQUE INDEX "secciones_grado_nombre_unico" ON "secciones" USING btree ("grado_id",lower("nombre"));