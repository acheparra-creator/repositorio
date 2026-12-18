import Image from "next/image";

// Logo del condominio a todo lo ancho. Archivo: public/logo-cumbres.webp
export function Logo() {
  return (
    <Image src="/logo-cumbres.webp" alt="Cumbres Residencial" width={1277} height={452} priority unoptimized
      className="block h-auto w-full" />
  );
}
