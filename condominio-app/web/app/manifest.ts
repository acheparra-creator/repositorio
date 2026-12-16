import type { MetadataRoute } from "next";

// Permite instalar la app en la pantalla de inicio. En iPhone es obligatorio para recibir avisos.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mi condominio",
    short_name: "Condominio",
    description: "Accesos, avisos, pagos y reportes del condominio",
    lang: "es-MX",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0f5f66",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icono-mascara.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
