ALTER TABLE "usuarios" ADD COLUMN "debe_cambiar_contrasena" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "colegios" DROP COLUMN "debe_cambiar_contrasena";