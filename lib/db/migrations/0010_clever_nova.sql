CREATE TYPE "public"."metodo_pago" AS ENUM('efectivo', 'transferencia', 'yape', 'plin', 'tarjeta', 'otro');--> statement-breakpoint
CREATE TYPE "public"."tipo_concepto" AS ENUM('matricula', 'pension', 'otro');--> statement-breakpoint
CREATE TABLE "conceptos_pago" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"periodo_id" uuid NOT NULL,
	"etapa_id" uuid,
	"nombre" text NOT NULL,
	"tipo" "tipo_concepto" NOT NULL,
	"monto_centimos" integer NOT NULL,
	"fecha_vencimiento" date NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conceptos_id_colegio_unico" UNIQUE("id","colegio_id"),
	CONSTRAINT "conceptos_monto_valido" CHECK ("conceptos_pago"."monto_centimos" > 0)
);
--> statement-breakpoint
ALTER TABLE "conceptos_pago" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "correlativos" (
	"colegio_id" uuid NOT NULL,
	"serie" text NOT NULL,
	"ultimo_numero" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "correlativos_colegio_id_serie_pk" PRIMARY KEY("colegio_id","serie")
);
--> statement-breakpoint
ALTER TABLE "correlativos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cuotas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"matricula_id" uuid NOT NULL,
	"concepto_id" uuid NOT NULL,
	"monto_centimos" integer NOT NULL,
	"descuento_centimos" integer DEFAULT 0 NOT NULL,
	"motivo_descuento" text,
	"fecha_vencimiento" date NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cuotas_matricula_concepto_unico" UNIQUE("matricula_id","concepto_id"),
	CONSTRAINT "cuotas_id_colegio_unico" UNIQUE("id","colegio_id"),
	CONSTRAINT "cuotas_monto_valido" CHECK ("cuotas"."monto_centimos" > 0),
	CONSTRAINT "cuotas_descuento_valido" CHECK ("cuotas"."descuento_centimos" >= 0 and "cuotas"."descuento_centimos" <= "cuotas"."monto_centimos"),
	CONSTRAINT "cuotas_descuento_con_motivo" CHECK ("cuotas"."descuento_centimos" = 0 or "cuotas"."motivo_descuento" is not null)
);
--> statement-breakpoint
ALTER TABLE "cuotas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pagos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"colegio_id" uuid NOT NULL,
	"cuota_id" uuid NOT NULL,
	"monto_centimos" integer NOT NULL,
	"fecha_pago" date NOT NULL,
	"metodo" "metodo_pago" NOT NULL,
	"numero_operacion" text,
	"serie" text NOT NULL,
	"numero" integer NOT NULL,
	"registrado_por" uuid,
	"anulado" boolean DEFAULT false NOT NULL,
	"motivo_anulacion" text,
	"anulado_por" uuid,
	"anulado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pagos_recibo_unico" UNIQUE("colegio_id","serie","numero"),
	CONSTRAINT "pagos_monto_valido" CHECK ("pagos"."monto_centimos" > 0),
	CONSTRAINT "pagos_anulacion_completa" CHECK (not "pagos"."anulado" or ("pagos"."motivo_anulacion" is not null and "pagos"."anulado_en" is not null))
);
--> statement-breakpoint
ALTER TABLE "pagos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conceptos_pago" ADD CONSTRAINT "conceptos_pago_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conceptos_pago" ADD CONSTRAINT "conceptos_periodo_fk" FOREIGN KEY ("periodo_id","colegio_id") REFERENCES "public"."periodos_academicos"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conceptos_pago" ADD CONSTRAINT "conceptos_etapa_fk" FOREIGN KEY ("etapa_id","colegio_id") REFERENCES "public"."etapas"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correlativos" ADD CONSTRAINT "correlativos_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_matricula_fk" FOREIGN KEY ("matricula_id","colegio_id") REFERENCES "public"."matriculas"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_concepto_fk" FOREIGN KEY ("concepto_id","colegio_id") REFERENCES "public"."conceptos_pago"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_colegio_id_colegios_id_fk" FOREIGN KEY ("colegio_id") REFERENCES "public"."colegios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_anulado_por_usuarios_id_fk" FOREIGN KEY ("anulado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_cuota_fk" FOREIGN KEY ("cuota_id","colegio_id") REFERENCES "public"."cuotas"("id","colegio_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conceptos_periodo_idx" ON "conceptos_pago" USING btree ("periodo_id");--> statement-breakpoint
CREATE INDEX "cuotas_matricula_idx" ON "cuotas" USING btree ("matricula_id");--> statement-breakpoint
CREATE INDEX "cuotas_vencimiento_idx" ON "cuotas" USING btree ("colegio_id","fecha_vencimiento");--> statement-breakpoint
CREATE INDEX "pagos_cuota_idx" ON "pagos" USING btree ("cuota_id");--> statement-breakpoint
CREATE INDEX "pagos_fecha_idx" ON "pagos" USING btree ("colegio_id","fecha_pago");--> statement-breakpoint
CREATE POLICY "conceptos_ver_de_mi_colegio" ON "conceptos_pago" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("conceptos_pago"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid);--> statement-breakpoint
CREATE POLICY "correlativos_ver_de_mi_colegio" ON "correlativos" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("correlativos"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid);--> statement-breakpoint
CREATE POLICY "cuotas_ver_con_permiso" ON "cuotas" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("cuotas"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid and exists (
  select 1 from usuario_roles ur
  join rol_permisos rp on rp.rol_id = ur.rol_id
  where ur.usuario_id = ((select auth.jwt()) ->> 'usuario_id')::uuid
    and rp.permiso = 'pagos.ver'
));--> statement-breakpoint
CREATE POLICY "pagos_ver_con_permiso" ON "pagos" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("pagos"."colegio_id" = ((select auth.jwt()) ->> 'colegio_id')::uuid and exists (
  select 1 from usuario_roles ur
  join rol_permisos rp on rp.rol_id = ur.rol_id
  where ur.usuario_id = ((select auth.jwt()) ->> 'usuario_id')::uuid
    and rp.permiso = 'pagos.ver'
));