import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Cabeceras de seguridad para todas las páginas. La cámara solo para esta app (escáner de la caseta y fotos).
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
      ],
    }];
  },
  // Comprobantes y facturas: hasta 1 MB de archivo más los campos del formulario.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  // Todas las pantallas dependen del usuario y de datos en vivo: sin prerender ni caché de componentes.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
