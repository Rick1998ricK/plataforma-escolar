import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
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

// Se ejecuta antes de dibujar la página: aplica el tema guardado sin parpadeo.
// Por defecto, oscuro.
const SCRIPT_TEMA = `
try {
  if (localStorage.getItem("tema") !== "claro") document.documentElement.classList.add("dark");
} catch (error) {
  document.documentElement.classList.add("dark");
}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Script id="tema" strategy="beforeInteractive">
          {SCRIPT_TEMA}
        </Script>
        {children}
      </body>
    </html>
  );
}