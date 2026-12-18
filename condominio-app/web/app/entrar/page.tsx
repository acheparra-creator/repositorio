import Link from "next/link";
import { connection } from "next/server";
import { pool } from "@/lib/db";
import { loginDeDesarrollo } from "@/lib/auth";
import { entradaPorCorreo } from "@/lib/entrada";
import { entrarComo } from "./actions";
import { Logo } from "@/components/Logo";
import { FormularioCorreo } from "./FormularioCorreo";

export default async function Entrar() {
  await connection(); // siempre en el momento: la lista y DEV_LOGIN no se fijan al compilar
  if (!loginDeDesarrollo() && entradaPorCorreo()) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="-mx-6 -mt-6 mb-6 bg-bg"><Logo /></h1>
        <p className="mt-2 text-text-muted">Te mandamos un código a tu correo. Solo entran las cuentas que dio de alta la administración.</p>
        <FormularioCorreo />
        <p className="mt-6 text-center"><Link href="/privacidad" className="underline text-text-muted">Aviso de privacidad</Link></p>
      </main>
    );
  }
  if (!loginDeDesarrollo()) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="-mx-6 -mt-6 mb-6 bg-bg"><Logo /></h1>
        <p className="mt-2 text-text-muted">
          La entrada por correo todavía no está configurada. Pide acceso a la administración.
        </p>
        <p className="mt-6 text-center"><Link href="/privacidad" className="underline text-text-muted">Aviso de privacidad</Link></p>
      </main>
    );
  }
  const { rows } = await pool.query<{ id: string; nombre: string; rol: string }>(
    "select id, nombre, rol from perfiles where activo order by rol, nombre",
  );
  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="-mx-6 -mt-6 mb-6 bg-bg"><Logo /></h1>
      <p className="mt-1 rounded-[12px] bg-warning-soft p-3 text-warning">
        Modo de prueba: elige un usuario ficticio. Esta pantalla no existe en producción.
      </p>
      <ul className="mt-5 space-y-3">
        {rows.map((p) => (
          <li key={p.id}>
            <form action={entrarComo}>
              <input type="hidden" name="id" value={p.id} />
              <button className="btn btn-secondary w-full justify-between">
                <span>{p.nombre}</span>
                <span className="text-[15px] text-text-muted">{p.rol}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
        <p className="mt-6 text-center"><Link href="/privacidad" className="underline text-text-muted">Aviso de privacidad</Link></p>
    </main>
  );
}
