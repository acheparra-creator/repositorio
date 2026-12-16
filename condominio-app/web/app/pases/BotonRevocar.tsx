"use client";
import { revocarPase } from "./actions";

export function BotonRevocar({ id, nombre }: { id: string; nombre: string }) {
  return (
    <form action={revocarPase} onSubmit={(e) => {
      if (!confirm(`¿Revocar el pase de ${nombre}? Ya no podrá entrar con ese QR.`)) e.preventDefault();
    }}>
      <input type="hidden" name="id" value={id} />
      <button className="btn btn-ghost text-danger">Revocar</button>
    </form>
  );
}
