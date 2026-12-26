import initSqlJs from 'sql.js';
import type { Page } from '@playwright/test';

export type Fila = Record<string, string | number | null>;

/** Vuelca los datos actuales de la app a SQLite y ejecuta una consulta. */
export async function consultar(page: Page, sql: string): Promise<Fila[]> {
  const script: string = await page.evaluate(() => (window as any).__t.sqlTexto());
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.exec(script);
    const r = db.exec(sql).pop();
    return r ? r.values.map(v => Object.fromEntries(r.columns.map((c, i) => [c, v[i] as string | number | null]))) : [];
  } finally {
    db.close();
  }
}
