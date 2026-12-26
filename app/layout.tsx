import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Plataforma escolar",
  description: "Gestión de matrículas, notas y pagos",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // El tema se guarda en una cookie: el servidor ya envia la pagina con el color correcto.
  // Por defecto, oscuro.
  const oscuro = (await cookies()).get("tema")?.value !== "claro";

  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased${oscuro ? " dark" : ""}`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}