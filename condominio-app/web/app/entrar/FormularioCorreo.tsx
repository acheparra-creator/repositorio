"use client";
import { useActionState } from "react";
import { entrarConCorreo, type EstadoEntrada } from "./actions";

const inicial: EstadoEntrada = { paso: "correo", email: "", mensaje: "", error: false };

export function FormularioCorreo() {
  const [e, accion, enviando] = useActionState(entrarConCorreo, inicial);
  return (
    <form action={accion} className="card mt-5 space-y-4">
      {e.paso === "correo" ? (
        <>
          <div>
            <label htmlFor="email" className="field-label">Tu correo</label>
            <input id="email" name="email" type="email" required autoComplete="email" inputMode="email"
              defaultValue={e.email} className="field-input" />
          </div>
          <button name="accion" value="enviar" disabled={enviando} className="btn btn-primary btn-lg w-full">
            {enviando ? "Enviando…" : "Mandarme un código"}
          </button>
        </>
      ) : (
        <>
          <input type="hidden" name="email" value={e.email} />
          <p className="text-text-muted">Revisa <strong className="text-text">{e.email}</strong> (también la carpeta de spam).</p>
          <div>
            <label htmlFor="codigo" className="field-label">Código de 6 dígitos</label>
            <input id="codigo" name="codigo" required autoComplete="one-time-code" inputMode="numeric"
              pattern="[0-9 ]{6,7}" maxLength={7} className="field-input text-center text-[28px] tracking-[0.3em]" />
          </div>
          <button name="accion" value="verificar" disabled={enviando} className="btn btn-primary btn-lg w-full">
            {enviando ? "Comprobando…" : "Entrar"}
          </button>
          <div className="flex gap-3">
            <button name="accion" value="enviar" formNoValidate disabled={enviando} className="btn btn-secondary flex-1">Mandar otro código</button>
            <button name="accion" value="otro" formNoValidate disabled={enviando} className="btn btn-secondary flex-1">Otro correo</button>
          </div>
        </>
      )}
      {e.mensaje && (
        <p role={e.error ? "alert" : "status"} data-testid="mensaje-entrada"
          className={`rounded-[12px] p-3 font-semibold ${e.error ? "bg-danger-soft text-danger" : "bg-success-soft text-success"}`}>
          {e.mensaje}
        </p>
      )}
    </form>
  );
}
