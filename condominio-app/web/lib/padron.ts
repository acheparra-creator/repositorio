// Lectura y revisión del padrón (CSV exportado de Excel). Funciones puras: las usan la página de
// administración y scripts/importar-padron.mjs.
export const TIPOS = ["titular", "familiar", "encargado", "inquilino"] as const;
export const ROLES = ["residente", "comite", "admin", "guardia"] as const;

export type Persona = {
  nombre: string; correo: string | null; telefono: string | null; rol: string;
  casas: { casa: string; tipo: string }[]; lineas: number[];
};
export type Base = {
  unidades: string[];                          // números de casa existentes
  titulares: Record<string, string>;           // casa → nombre del titular activo
  miembros: { casa: string; nombre: string }[]; // membresías activas
  staff: { rol: string; nombre: string }[];    // perfiles que no son residentes
};
export type Revision = { personas: Persona[]; yaCargadas: string[]; errores: string[]; sinTitular: string[]; filas: number };

export const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// CSV con comillas, BOM y separador , o ;
export function leerCsv(texto: string): string[][] {
  texto = texto.replace(/^\uFEFF/, "");
  const primera = texto.split(/\r?\n/)[0];
  const sep = (primera.match(/;/g) ?? []).length > (primera.match(/,/g) ?? []).length ? ";" : ",";
  const filas: string[][] = []; let fila: string[] = [], campo = "", comillas = false;
  const cerrarFila = () => { fila.push(campo); campo = ""; if (fila.some((x) => x.trim())) filas.push(fila); fila = []; };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && texto[i + 1] === "\n") i++; cerrarFila(); }
    else campo += c;
  }
  cerrarFila();
  return filas;
}

export function revisarPadron(texto: string, base: Base, exigirCorreo: boolean): Revision {
  const filas = leerCsv(texto);
  const errores: string[] = [];
  if (filas.length < 2) return { personas: [], yaCargadas: [], errores: ["El archivo está vacío."], sinTitular: [], filas: 0 };
  const encabezado = filas.shift()!.map(normalizar);
  const col = (n: string) => encabezado.indexOf(n);
  for (const n of ["casa", "nombre"]) if (col(n) < 0) errores.push(`Falta la columna "${n}". Encontré: ${encabezado.join(", ")}.`);
  if (errores.length) return { personas: [], yaCargadas: [], errores, sinTitular: [], filas: filas.length };

  const porClave = new Map<string, Persona>();
  filas.forEach((f, i) => {
    const linea = i + 2;
    const v = (n: string) => (col(n) >= 0 ? (f[col(n)] ?? "").trim() : "");
    const casa = v("casa").replace(/^casa\s*/i, "");
    const nombre = v("nombre").replace(/\s+/g, " ");
    const correo = v("correo").toLowerCase() || null;
    const telefono = v("telefono").slice(0, 30) || null;
    const tipo = normalizar(v("tipo")) || "titular";
    const rol = normalizar(v("rol")) || "residente";
    if (!(ROLES as readonly string[]).includes(rol)) return errores.push(`Línea ${linea}: rol "${rol}" no válido.`);
    if (rol === "residente" && !/^\d+$/.test(casa)) return errores.push(`Línea ${linea}: casa "${casa}" no es un número.`);
    if (rol === "residente" && !(TIPOS as readonly string[]).includes(tipo)) return errores.push(`Línea ${linea}: tipo "${tipo}" no válido.`);
    if (nombre.length < 3) return errores.push(`Línea ${linea}: falta el nombre.`);
    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return errores.push(`Línea ${linea}: correo "${correo}" no válido.`);
    const clave = correo ?? `sin-correo:${normalizar(nombre)}`;
    const p = porClave.get(clave) ?? { nombre, correo, telefono, rol, casas: [], lineas: [] };
    if (p.rol !== rol) errores.push(`Línea ${linea}: ${correo} aparece con dos roles distintos.`);
    if (rol === "residente") {
      if (p.casas.some((c) => c.casa === casa)) errores.push(`Línea ${linea}: ${nombre} repetido en la casa ${casa}.`);
      p.casas.push({ casa, tipo });
    }
    p.lineas.push(linea);
    porClave.set(clave, p);
  });

  // Ya cargadas (misma persona en las mismas casas): se saltan, así repetir tras un error es seguro.
  const miembros = new Set(base.miembros.map((m) => `${m.casa}|${normalizar(m.nombre)}`));
  const staff = new Set(base.staff.map((s) => `${s.rol}|${normalizar(s.nombre)}`));
  const yaCargadas: string[] = [];
  const personas: Persona[] = [];
  for (const p of porClave.values()) {
    const esta = p.casas.length
      ? p.casas.every((c) => miembros.has(`${c.casa}|${normalizar(p.nombre)}`))
      : staff.has(`${p.rol}|${normalizar(p.nombre)}`);
    if (esta) yaCargadas.push(p.nombre); else personas.push(p);
  }

  const unidades = new Set(base.unidades);
  const titularEnArchivo = new Map<string, string>();
  for (const p of personas) {
    if (exigirCorreo && !p.correo) errores.push(`Línea ${p.lineas[0]}: ${p.nombre} no tiene correo (sin correo no puede entrar).`);
    for (const c of p.casas) {
      if (!unidades.has(c.casa)) errores.push(`${p.nombre}: la casa ${c.casa} no existe.`);
      if (c.tipo !== "titular") continue;
      if (titularEnArchivo.has(c.casa)) errores.push(`Casa ${c.casa}: dos titulares (${titularEnArchivo.get(c.casa)} y ${p.nombre}).`);
      if (base.titulares[c.casa]) errores.push(`Casa ${c.casa}: ya tiene titular (${base.titulares[c.casa]}).`);
      titularEnArchivo.set(c.casa, p.nombre);
    }
  }
  const sinTitular = base.unidades.filter((n) => !titularEnArchivo.has(n) && !base.titulares[n]).sort((a, b) => Number(a) - Number(b));
  return { personas, yaCargadas, errores, sinTitular, filas: filas.length };
}
