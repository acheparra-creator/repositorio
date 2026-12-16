import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { ajustes } from "@/lib/finanzas";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { Pestanas } from "../Pestanas";
import { guardarAjustes } from "../actions";

export default async function Ajustes() {
  const u = await exigirRol("admin");
  const a = await comoUsuario(u.id, ajustes);
  const cuota = a && Number(a.cuota_centavos) > 0 ? (Number(a.cuota_centavos) / 100).toFixed(2) : "";
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Ajustes de cobro</h1>
        <Pestanas actual="/finanzas/ajustes" admin />
        <FormAccion accion={guardarAjustes} boton="Guardar" className="card space-y-4" testid="ajustes">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cuota" className="field-label">Cuota mensual por casa</label>
              <input id="cuota" name="cuota" required inputMode="decimal" defaultValue={cuota} className="field-input" />
            </div>
            <div>
              <label htmlFor="dia" className="field-label">Vence el día</label>
              <input id="dia" name="dia" type="number" min={1} max={28} required defaultValue={a?.dia_vence ?? 10} className="field-input" />
            </div>
          </div>
          <p className="text-text-muted">Los vecinos ven estos datos en su estado de cuenta para transferir.</p>
          <div>
            <label htmlFor="banco" className="field-label">Banco</label>
            <input id="banco" name="banco" defaultValue={a?.banco ?? ""} className="field-input" />
          </div>
          <div>
            <label htmlFor="clabe" className="field-label">CLABE (18 dígitos)</label>
            <input id="clabe" name="clabe" inputMode="numeric" defaultValue={a?.clabe ?? ""} className="field-input font-mono" />
          </div>
          <div>
            <label htmlFor="titular" className="field-label">A nombre de</label>
            <input id="titular" name="titular" defaultValue={a?.titular_cuenta ?? ""} className="field-input" />
          </div>
        </FormAccion>
      </main>
    </>
  );
}
