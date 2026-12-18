import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible } from "next/font/google";
import "./globals.css";

const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
});

export const metadata: Metadata = {
  title: "Cumbres Residencial",
  description: "Accesos, avisos, pagos y reportes del condominio",
  appleWebApp: { capable: true, title: "Cumbres", statusBarStyle: "default" },
  robots: { index: false, follow: false }, // app privada del condominio: fuera de los buscadores
};

export const viewport: Viewport = { themeColor: "#3f5f35", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className={atkinson.variable}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
