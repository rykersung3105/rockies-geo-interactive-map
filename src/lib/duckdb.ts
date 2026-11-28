import type { AsyncDuckDB, AsyncDuckDBConnection, DuckDBBundles } from '@duckdb/duckdb-wasm';

export interface DuckDbInstance {
  db: AsyncDuckDB;
  connection: AsyncDuckDBConnection;
  worker: Worker;
  loadSpatialExtension: () => Promise<void>;
}

let instancePromise: Promise<DuckDbInstance> | null = null;

/**
 * Lazily downloads and initializes @duckdb/duckdb-wasm only when enabled.
 */
export function loadDuckDb(customBundles?: DuckDBBundles): Promise<DuckDbInstance> {
  if (!instancePromise) {
    instancePromise = (async () => {
      const duckdb = await import('@duckdb/duckdb-wasm');
      const bundles = customBundles ?? duckdb.getJsDelivrBundles();
      const bundle = await duckdb.selectBundle(bundles);

      if (!bundle.mainWorker) {
        throw new Error('DuckDB-Wasm bundle is missing mainWorker URL.');
      }

      const workerUrl = URL.createObjectURL(
        new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' }),
      );
      const worker = new Worker(workerUrl);
      URL.revokeObjectURL(workerUrl);

      const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
      const db = new duckdb.AsyncDuckDB(logger, worker);
      await db.instantiate(bundle.mainModule, bundle.pthreadWorker);

      const connection = await db.connect();

      let spatialLoaded = false;
      const loadSpatialExtension = async () => {
        if (spatialLoaded) return;
        await connection.query('INSTALL spatial; LOAD spatial;');
        spatialLoaded = true;
      };

      return { db, connection, worker, loadSpatialExtension };
    })().catch((error) => {
      instancePromise = null;
      throw error;
    });
  }

  return instancePromise;
}

/**
 * Terminates the active DuckDB-Wasm worker and releases resources.
 */
export async function disposeDuckDb(): Promise<void> {
  if (!instancePromise) return;
  const pending = instancePromise;
  instancePromise = null;

  try {
    const { db, connection, worker } = await pending;
    await connection.close();
    await db.terminate();
    worker.terminate();
  } catch {
    // Ignore teardown errors if initialization already failed
  }
}
