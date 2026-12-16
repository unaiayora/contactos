// Contexto de cada petición en Cloudflare: la base de datos del comercial y las tareas en
// segundo plano (avisos) que hay que esperar antes de terminar.
import { AsyncLocalStorage } from 'node:async_hooks';

export const als = new AsyncLocalStorage();
export const contexto = () => als.getStore();

/** Ejecuta fn con la base de datos `db` y espera a los avisos que haya lanzado. */
export async function conDb(db, fn) {
  const store = { db, pendientes: [] };
  return als.run(store, async () => {
    try {
      return await fn();
    } finally {
      await Promise.allSettled(store.pendientes);
    }
  });
}
