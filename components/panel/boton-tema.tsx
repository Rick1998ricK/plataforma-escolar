"use client";

import { Moon, Sun } from "lucide-react";

export function BotonTema() {
  function cambiarTema() {
    const oscuro = document.documentElement.classList.toggle("dark");
    // Cookie por un año: en la proxima visita el servidor ya envia el tema elegido
    document.cookie = `tema=${oscuro ? "oscuro" : "claro"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <button
      type="button"
      onClick={cambiarTema}
      className="flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label="Cambiar entre modo claro y oscuro"
    >
      <Sun className="size-5 dark:hidden" />
      <Moon className="hidden size-5 dark:block" />
    </button>
  );
}