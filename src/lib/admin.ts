import { supabase, supabaseConfigurado } from './supabase';

export type Rol = 'admin' | 'secretaria' | 'tesoreria' | 'diputado' | 'lectura';

export interface Sesion {
  email: string;
  nombre: string;
  rol: Rol;
}

export const ROLES: Record<Rol, string> = {
  admin: 'Administrador',
  secretaria: 'Secretaría',
  tesoreria: 'Tesorería',
  diputado: 'Diputado Mayor de Gobierno',
  lectura: 'Solo lectura',
};

export type Area = 'hermanos' | 'cuotas' | 'cofradia' | 'junta';

/** Quién puede MODIFICAR cada área (la base de datos aplica lo mismo con RLS). */
const ESCRITURA: Record<Area, Rol[]> = {
  hermanos: ['admin', 'secretaria'],
  cuotas: ['admin', 'tesoreria'],
  cofradia: ['admin', 'diputado'],
  junta: ['admin'],
};

export function puedeEditar(rol: Rol, area: Area): boolean {
  return ESCRITURA[area].includes(rol);
}

/**
 * Comprueba que hay sesión iniciada y que la persona pertenece a la junta.
 * Si no, redirige al login. Devuelve los datos de la sesión.
 */
export async function requerirSesion(soloAdmin = false): Promise<Sesion> {
  if (!supabaseConfigurado) {
    mostrarError('Falta configurar Supabase (PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY).');
    return detener(); // Supabase no configurado
  }

  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    irAlLogin();
    return detener(); // Sin sesión
  }

  // Valida el token contra el servidor (no solo lo guardado en el navegador)
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    await supabase.auth.signOut();
    irAlLogin();
    return detener(); // Sesión no válida
  }

  // Si la cuenta tiene verificación en dos pasos, exigir el código antes de seguir
  if (await faltaSegundoPaso()) {
    irAlLogin();
    return detener();
  }

  const { data: rol } = await supabase.rpc('mi_rol');
  if (!rol) {
    await supabase.auth.signOut();
    irAlLogin('sin-acceso');
    return detener(); // Sin acceso
  }

  const email = userData.user.email ?? '';
  const { data: fila } = await supabase.from('junta').select('nombre').eq('email', email.toLowerCase()).maybeSingle();

  if (soloAdmin && rol !== 'admin') {
    location.replace('/admin');
    return detener(); // Solo admin
  }

  // Si se cierra la sesión en otra pestaña, salir también aquí
  supabase.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT') irAlLogin();
  });

  const sesion: Sesion = { email, nombre: fila?.nombre ?? email, rol: rol as Rol };
  pintarCabecera(sesion);
  document.body.classList.add('listo');
  return sesion;
}

/**
 * ¿La cuenta tiene verificación en dos pasos y aún no se ha introducido el código?
 * Si la comprobación falla, devuelve false: la base de datos sigue exigiendo el
 * código igualmente (función mi_rol), así que no se abre ningún acceso.
 */
export async function faltaSegundoPaso(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    return data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
  } catch {
    return false;
  }
}

/** Detiene la página mientras el navegador redirige (la promesa nunca se resuelve). */
function detener(): Promise<never> {
  return new Promise(() => {});
}

function irAlLogin(motivo?: string) {
  const destino = location.pathname + location.search;
  const params = new URLSearchParams({ volver: destino });
  if (motivo) params.set('motivo', motivo);
  location.replace(`/admin/login?${params}`);
}

function pintarCabecera(s: Sesion) {
  const nombre = document.getElementById('usuario-nombre');
  const rol = document.getElementById('usuario-rol');
  if (nombre) nombre.textContent = s.nombre;
  if (rol) rol.textContent = ROLES[s.rol];
  document.querySelectorAll<HTMLElement>('[data-solo-admin]').forEach((el) => {
    el.hidden = s.rol !== 'admin';
  });
  document.getElementById('btn-salir')?.addEventListener('click', async () => {
    await supabase.auth.signOut();
    location.replace('/admin/login');
  });
}

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------

/** Escapa texto para insertarlo en HTML de forma segura (evita XSS). */
export function esc(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function $(selector: string, raiz: ParentNode = document): HTMLElement {
  const el = raiz.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`No existe ${selector}`);
  return el;
}

export function fecha(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

export function euros(n: number | string | null | undefined): string {
  return Number(n ?? 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}

export function nombreCompleto(h: { nombre: string; apellidos: string }): string {
  return `${h.apellidos}, ${h.nombre}`;
}

/** Quita tildes y pasa a minúsculas, para búsquedas. */
export function normalizar(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

let temporizadorAviso: ReturnType<typeof setTimeout> | undefined;

export function aviso(texto: string, tipo: 'ok' | 'error' = 'ok') {
  let el = document.getElementById('aviso');
  if (!el) {
    el = document.createElement('div');
    el.id = 'aviso';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = texto;
  el.className = `aviso aviso-${tipo} visible`;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => el!.classList.remove('visible'), tipo === 'error' ? 6000 : 3000);
}

export function mostrarError(texto: string) {
  aviso(texto, 'error');
}

/** Traduce los errores más comunes de Supabase/PostgreSQL. */
export function traducirError(e: { message?: string; code?: string } | null): string {
  if (!e) return 'Error desconocido';
  if (e.code === '23505') return 'Ya existe un registro con ese valor (duplicado).';
  if (e.code === '42501') return 'No tienes permiso para hacer esto.';
  if (e.code === '23503') return 'No se puede: hay datos relacionados.';
  return e.message ?? 'Error desconocido';
}

/** Descarga todas las filas de una consulta (Supabase limita a 1000 por petición). */
export async function traerTodo<T>(
  consulta: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: any }>,
): Promise<T[]> {
  const paso = 1000;
  const filas: T[] = [];
  for (let desde = 0; ; desde += paso) {
    const { data, error } = await consulta(desde, desde + paso - 1);
    if (error) throw error;
    filas.push(...(data ?? []));
    if (!data || data.length < paso) break;
  }
  return filas;
}

/** Genera y descarga un CSV que se abre bien en Excel (separador ; y BOM). */
export function descargarCSV(nombreArchivo: string, cabeceras: string[], filas: unknown[][]) {
  const celda = (v: unknown) => {
    let s = String(v ?? '');
    // Evita inyección de fórmulas al abrir en Excel
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const texto = [cabeceras, ...filas].map((f) => f.map(celda).join(';')).join('\r\n');
  const blob = new Blob(['﻿' + texto], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombreArchivo;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Lee un CSV (separado por ; o ,) y devuelve filas como objetos con las cabeceras en minúscula. */
export function leerCSV(texto: string): Record<string, string>[] {
  texto = texto.replace(/^﻿/, '');
  const primeraLinea = texto.split(/\r?\n/, 1)[0] ?? '';
  const sep = (primeraLinea.match(/;/g)?.length ?? 0) >= (primeraLinea.match(/,/g)?.length ?? 0) ? ';' : ',';

  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); filas.push(fila); fila = []; campo = '';
    } else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }

  const [cab, ...resto] = filas.filter((f) => f.some((c) => c.trim()));
  if (!cab) return [];
  // Las columnas sin título (o repetidas) se llaman _0, _1… para no pisarse
  const vistas = new Set<string>();
  const claves = cab.map((c, i) => {
    let k = normalizar(c.trim()).replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '').replace(/^_+|_+$/g, '');
    if (!k || vistas.has(k)) k = `_${i}`;
    vistas.add(k);
    return k;
  });
  return resto.map((f) => Object.fromEntries(claves.map((k, i) => [k, (f[i] ?? '').trim()])));
}

/** Lee un archivo de texto: UTF-8 o, si no lo es (CSV guardado desde Excel en Windows), Windows-1252. */
export async function leerArchivoTexto(archivo: File): Promise<string> {
  const bytes = await archivo.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Valor de la primera columna existente y no vacía. */
export function valorCSV(fila: Record<string, string>, ...claves: string[]): string | null {
  for (const k of claves) if (fila[k]?.trim()) return fila[k].trim().replace(/\s+/g, ' ');
  return null;
}

/** Interpreta una casilla de año del Excel de cuotas de la hermandad. */
export type CasillaCuota =
  | { tipo: 'vacia' }
  | { tipo: 'baja' }
  | { tipo: 'cuota'; pagado: boolean; metodo: string | null; notas: string | null };

export function leerCasillaCuota(texto: string | undefined): CasillaCuota {
  const original = (texto ?? '').trim().replace(/\s+/g, ' ');
  const t = normalizar(original);
  if (!t) return { tipo: 'vacia' };
  if (t === 'baja') return { tipo: 'baja' };
  if (t === 'pagado' || t === 'pagada' || t === 'si') return { tipo: 'cuota', pagado: true, metodo: null, notas: null };
  if (t === 'banco') return { tipo: 'cuota', pagado: true, metodo: 'transferencia', notas: 'BANCO' };
  if (t.startsWith('nuev')) return { tipo: 'cuota', pagado: true, metodo: null, notas: 'NUEV@ HN@' };
  if (t === 'pendiente' || t === 'no') return { tipo: 'cuota', pagado: false, metodo: null, notas: null };
  return { tipo: 'cuota', pagado: false, metodo: null, notas: original.slice(0, 500) };
}

/** Texto de una cuota tal y como se escribe en el Excel de la hermandad. */
export function textoCasillaCuota(c: { pagado: boolean; notas: string | null } | undefined): string {
  if (!c) return '';
  if (c.notas) return c.notas;
  return c.pagado ? 'PAGADO' : '';
}

/** Columnas de años (2022, 2023…) de un CSV leído con leerCSV. */
export function columnasDeAnios(filas: Record<string, string>[]): number[] {
  return Object.keys(filas[0] ?? {}).filter((k) => /^(19|20)\d\d$/.test(k)).map(Number).sort((a, b) => b - a);
}

/** Convierte dd/mm/aaaa o aaaa-mm-dd a aaaa-mm-dd (o null). */
export function aFechaISO(t: string | undefined): string | null {
  if (!t) return null;
  t = t.trim();
  let a: string, m: string, d: string;
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const es = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (iso) [, a, m, d] = iso;
  else if (es) {
    [, d, m, a] = es;
    if (a.length === 2) a = `19${a}`;
  } else return null;
  // Descarta fechas imposibles (p. ej. 30/02 o 31/04)
  const f = new Date(Date.UTC(Number(a), Number(m) - 1, Number(d)));
  if (f.getUTCFullYear() !== Number(a) || f.getUTCMonth() !== Number(m) - 1 || f.getUTCDate() !== Number(d)) return null;
  return `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

/** Abre un <dialog> y resuelve con los datos del formulario al guardar, o null al cancelar. */
export function abrirDialogo(dialogo: HTMLDialogElement): Promise<FormData | null> {
  const form = dialogo.querySelector('form')!;
  return new Promise((resolver) => {
    const alCerrar = () => {
      form.removeEventListener('submit', alEnviar);
      dialogo.removeEventListener('close', alCerrar);
      resolver(null);
    };
    const alEnviar = (ev: SubmitEvent) => {
      ev.preventDefault();
      form.removeEventListener('submit', alEnviar);
      dialogo.removeEventListener('close', alCerrar);
      const datos = new FormData(form);
      dialogo.close();
      resolver(datos);
    };
    form.addEventListener('submit', alEnviar);
    dialogo.addEventListener('close', alCerrar);
    dialogo.querySelectorAll<HTMLButtonElement>('[data-cerrar]').forEach((b) => (b.onclick = () => dialogo.close()));
    dialogo.showModal();
  });
}

/** Rellena los campos de un formulario a partir de un objeto. */
export function rellenarFormulario(form: HTMLFormElement, datos: Record<string, any>) {
  form.reset();
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name || !(el.name in datos)) continue;
    const v = datos[el.name];
    if (el.type === 'checkbox') el.checked = Boolean(v);
    else el.value = v ?? '';
  }
}

/** Convierte FormData a objeto: '' → null, checkboxes → boolean. */
export function formularioAObjeto(form: HTMLFormElement, datos: FormData): Record<string, any> {
  const obj: Record<string, any> = {};
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name || el.name.startsWith('_')) continue;
    if (el.type === 'checkbox') obj[el.name] = el.checked;
    else {
      const v = String(datos.get(el.name) ?? '').trim();
      obj[el.name] = v === '' ? null : el.type === 'number' ? Number(v) : v;
    }
  }
  return obj;
}
