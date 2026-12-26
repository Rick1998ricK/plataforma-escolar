import "server-only";
import { createClient } from "@supabase/supabase-js";

// Cliente con la llave SECRETA: puede crear cuentas en Supabase Auth.
// "server-only" hace que la compilacion falle si alguien lo importa en el navegador.
export function crearClienteAdmin() {
  const llave = process.env.SUPABASE_SECRET_KEY;
  if (!llave) throw new Error("Falta SUPABASE_SECRET_KEY en .env.local");

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, llave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}