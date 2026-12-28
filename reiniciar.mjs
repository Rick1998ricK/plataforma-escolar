// reiniciar.mjs — BORRA TODOS LOS DATOS y deja el sistema como recien instalado.
// Las tablas, las reglas (RLS) y la funcion de la pulsera NO se tocan: solo los datos.
//
// Uso:  node --env-file=.env.local reiniciar.mjs
//
// Crea de nuevo:
//   - "Colegio Demo"   (demo.localhost:3000)   con su Director
//   - "Colegio Prueba" (prueba.localhost:3000) con su Director, para probar que
//     un colegio nunca ve los datos del otro.

import { createClient } from "@supabase/supabase-js";
import readline from "node:readline";
import postgres from "postgres";

// Los mismos permisos de lib/auth/permisos.ts (si agregas uno alla, agregalo aqui)
const PERMISOS = [
  "usuarios.gestionar",
  "estructura.configurar",
  "matriculas.ver",
  "matriculas.gestionar",
  "pagos.ver",
  "pagos.configurar",
  "pagos.registrar",
  "pagos.anular",
  "notas.registrar",
  "notas.gestionar",
  "notas.reabrir_periodo",
  "asistencia.registrar",
  "reportes.ver",
];

const { DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!DATABASE_URL || !NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error("Faltan variables. Ejecútalo así:  node --env-file=.env.local reiniciar.mjs");
  process.exit(1);
}

// ===== 1. Preguntar y confirmar =====
// Lee las respuestas linea por linea, en orden
const lineas = readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
async function preguntar(texto) {
  process.stdout.write(texto);
  const { value, done } = await lineas.next();
  if (done) fallar("No se recibió respuesta. No se borró nada.");
  return value;
}

console.log("\n⚠️  Esto BORRA todos los alumnos, matrículas, pagos, notas, asistencia y usuarios.");
console.log(`   Base de datos: ${new URL(DATABASE_URL).hostname}\n`);
if ((await preguntar("Escribe BORRAR TODO para continuar: ")).trim() !== "BORRAR TODO") {
  console.log("Cancelado. No se borró nada.");
  process.exit(0);
}

console.log("\nDirector del Colegio Demo (tú):");
const correoDemo = (await preguntar("  Correo: ")).trim().toLowerCase();
const claveDemo = await preguntar("  Contraseña nueva (mínimo 8, se ve al escribir): ");
console.log("\nDirector del Colegio Prueba (otro correo; sirve tucorreo+prueba@gmail.com):");
const correoPrueba = (await preguntar("  Correo: ")).trim().toLowerCase();
const clavePrueba = await preguntar("  Contraseña nueva (mínimo 8): ");
process.stdin.pause();

const correoValido = (correo) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo);
if (!correoValido(correoDemo) || !correoValido(correoPrueba)) fallar("Algún correo no es válido. No se borró nada.");
if (correoDemo === correoPrueba) fallar("Los dos correos deben ser distintos. No se borró nada.");
if (claveDemo.length < 8 || clavePrueba.length < 8) fallar("Las contraseñas deben tener al menos 8 caracteres. No se borró nada.");

const sql = postgres(DATABASE_URL, { prepare: false, onnotice: () => {} });
const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

try {
  // ===== 2. Vaciar todas las tablas del sistema (schema public) =====
  const tablas = await sql`select tablename from pg_tables where schemaname = 'public' order by tablename`;
  if (tablas.length > 0) {
    await sql.unsafe(`truncate table ${tablas.map((t) => `"public"."${t.tablename}"`).join(", ")} restart identity cascade`);
  }
  console.log(`\n✓ ${tablas.length} tablas vaciadas`);

  // ===== 3. Borrar todas las cuentas de acceso (Supabase Auth) =====
  let borradas = 0;
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 100 });
    if (error) throw error;
    if (data.users.length === 0) break;
    for (const cuenta of data.users) {
      const { error: errorBorrar } = await supabase.auth.admin.deleteUser(cuenta.id);
      if (errorBorrar) throw errorBorrar;
      borradas++;
    }
  }
  console.log(`✓ ${borradas} cuentas de acceso borradas`);

  // ===== 4. Crear los dos colegios con su Director =====
  await crearColegio({ nombre: "Colegio Demo", subdominio: "demo", color: null, correo: correoDemo, clave: claveDemo, nombres: "Ricardo", apellidos: "Romero Huamán" });
  await crearColegio({ nombre: "Colegio Prueba", subdominio: "prueba", color: "#0f766e", correo: correoPrueba, clave: clavePrueba, nombres: "Directora", apellidos: "de Prueba" });

  console.log("\nListo. Entra en:");
  console.log(`  http://demo.localhost:3000    con ${correoDemo}`);
  console.log(`  http://prueba.localhost:3000  con ${correoPrueba}\n`);
} catch (error) {
  console.error("\n✗ Algo falló:", error.message ?? error);
  console.error("  Vuelve a ejecutar el script: es seguro repetirlo.");
  process.exitCode = 1;
} finally {
  await sql.end();
}

async function crearColegio({ nombre, subdominio, color, correo, clave, nombres, apellidos }) {
  const { data, error } = await supabase.auth.admin.createUser({ email: correo, password: clave, email_confirm: true });
  if (error) throw error;

  await sql.begin(async (tx) => {
    const [colegio] = await tx`insert into colegios (nombre, subdominio, color_primario) values (${nombre}, ${subdominio}, ${color}) returning id`;
    const [usuario] = await tx`
      insert into usuarios (auth_id, colegio_id, nombres, apellidos)
      values (${data.user.id}, ${colegio.id}, ${nombres}, ${apellidos}) returning id`;
    const [rol] = await tx`
      insert into roles (colegio_id, nombre, descripcion)
      values (${colegio.id}, 'Director', 'Acceso total al sistema') returning id`;
    await tx`insert into rol_permisos ${tx(PERMISOS.map((permiso) => ({ rol_id: rol.id, permiso, colegio_id: colegio.id })))}`;
    await tx`insert into usuario_roles (usuario_id, rol_id, colegio_id) values (${usuario.id}, ${rol.id}, ${colegio.id})`;
  });
  console.log(`✓ ${nombre} (${subdominio}) con su Director ${correo}`);
}

function fallar(mensaje) {
  console.error(`\n✗ ${mensaje}`);
  process.exit(1);
}