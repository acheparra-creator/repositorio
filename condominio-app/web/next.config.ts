import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
