"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

// Abre el cuadro de impresion del navegador (desde ahi tambien se guarda en PDF)
export function BotonImprimir() {
  return (
    <Button type="button" onClick={() => window.print()} className="h-10 gap-2">
      <Printer className="size-4" />
      Imprimir o guardar PDF
    </Button>
  );
}