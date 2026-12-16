import Link from "next/link";
import { salir } from "@/app/entrar/actions";
import type { Usuario } from "@/lib/auth";

export function Encabezado({ u, volver }: { u: Usuario; volver?: string }) {
  const casas = u.unidades.map((x) => x.numero).join(" y ");
  return (
    <header className="flex items-center justify-between gap-3 border-b border-border bg-bg px-5 py-3">
      <div className="min-w-0">
        {volver ? (
          <Link href={volver} className="btn btn-ghost -ml-3 px-3">‹ Volver</Link>
        ) : (
          <>
            <p className="text-[15px] text-text-muted">{casas ? `Casa ${casas}` : u.rol}</p>
            <p className="truncate font-bold">{u.nombre}</p>
          </>
        )}
      </div>
      <form action={salir}>
        <button className="btn btn-ghost px-3">Salir</button>
      </form>
    </header>
  );
}
