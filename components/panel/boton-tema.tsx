"use client";

import { Moon, Sun } from "lucide-react";

export function BotonTema() {
  function cambiarTema() {
    const oscuro = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("tema", oscuro ? "oscuro" : "claro");
    } catch {
      // Navegacion privada o almacenamiento bloqueado: el cambio dura hasta recargar
    }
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