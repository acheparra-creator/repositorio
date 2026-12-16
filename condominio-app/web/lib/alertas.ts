import "server-only";
import { comoUsuario } from "./db";

export type Alerta = {
  id: string; tipo: string; unidad: string | null; nombre: string | null; creada: string;
  lat: number | null; lng: number | null; atiende: string | null; tomada: boolean; mia: boolean;
};

export const TIPOS_ALERTA: Record<string, string> = {
  emergencia: "Emergencia", intruso: "Intruso", medica: "Emergencia médica", incendio: "Incendio",
};

// Alertas activas que el usuario puede ver (RLS). El nombre de quien la activó
// y del guardia solo lo ven caseta y staff; los vecinos ven la casa y si ya la tomaron.
export async function alertasActivas(userId: string): Promise<Alerta[]> {
  return comoUsuario(userId, async (db) =>
    (await db.query(
      `select a.id, a.tipo, un.numero as unidad, p.nombre, a.created_at as creada, a.lat, a.lng,
              g.nombre as atiende, a.atendida_por is not null as tomada, a.perfil_id = auth.uid() as mia
       from alertas_panico a
       left join unidades un on un.id = a.unidad_id
       left join perfiles p on p.id = a.perfil_id
       left join perfiles g on g.id = a.atendida_por
       where a.estado = 'activa' order by a.created_at desc`,
    )).rows.map((r) => ({ ...r, creada: new Date(r.creada).toISOString() })),
  );
}
