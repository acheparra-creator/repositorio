// Revisa la configuración de producción al arrancar. Devuelve los problemas en palabras simples.
// Sin dependencias de Next: también la usa scripts/revisar-produccion.mjs.
export function problemasDeConfig(env: Record<string, string | undefined>): string[] {
  const p: string[] = [];
  if (!env.DATABASE_URL) p.push("Falta DATABASE_URL.");
  else {
    if (/:6543\b/.test(env.DATABASE_URL)) p.push("DATABASE_URL usa el puerto 6543 (Transaction pooler): usa el Session pooler, puerto 5432.");
    if (/localhost|127\.0\.0\.1/.test(env.DATABASE_URL)) p.push("DATABASE_URL apunta a una base local.");
  }
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) p.push("SESSION_SECRET falta o tiene menos de 32 caracteres.");
  if (env.DEV_LOGIN === "1") p.push("DEV_LOGIN=1: la entrada de prueba nunca va en producción. Ponlo en 0 o bórralo.");
  for (const k of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) if (!env[k]) p.push(`Falta ${k}.`);
  if (env.SUPABASE_URL && !/^https:\/\//.test(env.SUPABASE_URL)) p.push("SUPABASE_URL debe empezar con https://");
  if (env.SUPABASE_ANON_KEY && env.SUPABASE_ANON_KEY === env.SUPABASE_SERVICE_ROLE_KEY)
    p.push("SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY son iguales: copia cada una de su lugar.");
  if (env.SUPABASE_SERVICE_ROLE_KEY?.startsWith("sb_publishable_")) p.push("SUPABASE_SERVICE_ROLE_KEY tiene la llave pública: va la secreta (sb_secret_…).");
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) p.push("Faltan las llaves VAPID: sin ellas no llegan avisos ni alertas al celular.");
  if (!/^mailto:[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(env.VAPID_SUBJECT ?? "") || /tu-dominio|example\.com/.test(env.VAPID_SUBJECT ?? "")) p.push("VAPID_SUBJECT debe ser mailto: con un correo real de la administración.");
  for (const [k, v] of Object.entries(env)) if (v && /PON-AQUI/.test(v)) p.push(`${k} todavía tiene el texto de ejemplo.`);
  if (!env.AVISO_RESPONSABLE || !env.AVISO_CONTACTO) p.push("Faltan AVISO_RESPONSABLE y AVISO_CONTACTO para el aviso de privacidad.");
  return p;
}
