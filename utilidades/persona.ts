import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { App } from '../paginas/App';
import { motorSql } from './fixtures';

export const SITIO = 'http://127.0.0.1:4174';
type Op = { op: string; col?: string; id?: string; datos?: unknown };

/** Una persona con su propio navegador, conectada al servidor real. */
export class Persona extends App {
  /** Errores de JavaScript y contenido bloqueado por las cabeceras de seguridad. */
  static errores: string[] = [];
  private constructor(page: Page, readonly contexto: BrowserContext, readonly correo: string) { super(page); }

  static async abrir(browser: Browser, correo = '') {
    const contexto = await browser.newContext({ baseURL: SITIO, locale: 'es-PE', timezoneId: 'America/Lima' });
    const page = await contexto.newPage();
    await page.route('https://fonts.g*/**', r => r.abort());
    await page.route('**/sql-asm.js', motorSql);
    page.on('pageerror', e => Persona.errores.push(e.message));
    page.on('console', m => { if (/Content Security Policy/i.test(m.text())) Persona.errores.push(m.text()); });
    await page.goto('/');
    await expect(page.locator('main h1')).toBeVisible();
    return new Persona(page, contexto, correo);
  }
  async codigoRecibido(correo = this.correo): Promise<string> {
    return (await (await this.contexto.request.get('/pruebas/correo?para=' + encodeURIComponent(correo))).json()).codigo;
  }
  override async completarCodigo() {
    await expect(this.dialogo).toContainText('Enviamos un código a');
    await this.campo('Código de 6 dígitos').fill(await this.codigoRecibido());
    await this.enDialogo('Verificar').click();
  }
  /** Llama directo al servidor, como haría alguien que se salta la pantalla. */
  async api(ruta: string, data: unknown, origin = SITIO) {
    const r = await this.contexto.request.post('/api/' + ruta, { data, headers: { origin } });
    return { estado: r.status(), ...(await r.json()) } as { estado: number; error?: string; [k: string]: any };
  }
  mandar(...ops: Op[]) { return this.api('escribir', { ops }); }
  async datos() { return (await (await this.contexto.request.get('/api/datos')).json()) as { yo: string | null; datos: Record<string, Record<string, any>> }; }
}
export async function sqlServidor(p: Persona, q: string) {
  return (await p.contexto.request.get('/pruebas/sql?q=' + encodeURIComponent(q))).json();
}
