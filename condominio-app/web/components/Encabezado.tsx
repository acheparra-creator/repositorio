import Link from "next/link";
import type { Usuario } from "@/lib/auth";
import { AlarmaCaseta } from "@/app/caseta/AlarmaCaseta";
import { Logo } from "./Logo";

const ROL = { admin: "Administración", comite: "Comité", guardia: "Caseta", residente: "Residente" } as const;

export function Encabezado({ u, volver }: { u: Usuario; volver?: string }) {
  const casas = u.unidades.map((x) => x.numero).join(" y ");
  if (!volver) {
    return (
      <header className="border-b border-border bg-bg">
        <div className="mx-auto max-w-[720px]">
          <Logo />
          <div className="px-5 py-3">
            <p className="min-w-0 truncate text-[16px] text-text-muted">
              <span className="font-bold text-text">{u.nombre}</span> · {casas ? `Casa ${casas}` : ROL[u.rol]}
            </p>
          </div>
        </div>
      </header>
    );
  }
  return (
    <>
      <header className="border-b border-border bg-bg px-5 py-3">
        <Link href={volver} className="btn btn-ghost -ml-3 px-3">‹ Volver</Link>
      </header>
      {/* El guardia debe oír la alarma también fuera de la pantalla de la caseta. */}
      {u.rol === "guardia" && <AlarmaCaseta />}
    </>
  );
}
