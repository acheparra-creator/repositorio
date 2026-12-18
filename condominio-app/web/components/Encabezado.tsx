import Link from "next/link";
import { salir } from "@/app/entrar/actions";
import type { Usuario } from "@/lib/auth";
import { Logo } from "./Logo";

const ROL = { admin: "Administración", comite: "Comité", guardia: "Caseta", residente: "Residente" } as const;

export function Encabezado({ u, volver }: { u: Usuario; volver?: string }) {
  const casas = u.unidades.map((x) => x.numero).join(" y ");
  if (!volver) {
    return (
      <header className="border-b border-border bg-bg">
        <div className="mx-auto max-w-[720px]">
          <Logo />
          <div className="flex items-center justify-between gap-3 px-5 py-1">
            <p className="min-w-0 truncate text-[16px] text-text-muted">
              <span className="font-bold text-text">{u.nombre}</span> · {casas ? `Casa ${casas}` : ROL[u.rol]}
            </p>
            <form action={salir}><button className="btn btn-ghost -mr-3 px-3">Salir</button></form>
          </div>
        </div>
      </header>
    );
  }
  return (
    <header className="flex items-center justify-between gap-3 border-b border-border bg-bg px-5 py-3">
      <Link href={volver} className="btn btn-ghost -ml-3 px-3">‹ Volver</Link>
      <form action={salir}>
        <button className="btn btn-ghost px-3">Salir</button>
      </form>
    </header>
  );
}
