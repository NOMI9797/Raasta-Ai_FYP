/* global globalThis */
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import * as schema from './schema';

// Create the connection
const connectionString = process.env.DATABASE_URL!;

// Next.js dev compiles each route (and every hot reload) into its own module
// instance, so a module-level client would open a new pool each time and
// exhaust Postgres's connection limit. Reuse one client per process.
const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres> };

const client =
  globalForDb.pgClient ??
  postgres(connectionString, {
    // Managed Postgres needs SSL; set DATABASE_SSL=false for a local database
    ssl: process.env.DATABASE_SSL === 'false' ? false : 'require',
    max: 10,
    // Opening a connection to a cloud database costs about 2 s (TLS and the database's own start-up), a query on
    // an open one about 0.1 s. Closing idle connections after 20 s made most clicks pay that 2 s again, so keep
    // them for 20 minutes (DB_IDLE_TIMEOUT, seconds), longer than the worker's 15-minute sweep so its agent checks
    // don't reconnect each time, and renew each one every 30 minutes (docs/ai-hiring/21 §8, §12).
    idle_timeout: Number(process.env.DB_IDLE_TIMEOUT) || 1200,
    max_lifetime: 60 * 30,
    // Drizzle reads `timestamp` columns as UTC, so the session must write them as UTC too. On a
    // database set to local time (e.g. Asia/Karachi) every defaultNow() value was stored hours
    // ahead and read back in the future ("just now" for ever, wrong ordering against JS dates).
    connection: { TimeZone: 'UTC' },
  });

if (process.env.NODE_ENV !== 'production') globalForDb.pgClient = client;

// Create the database instance
export const db = drizzle(client, { schema });

/**
 * Opens a few connections ahead of the first requests (called once when the server starts), so the first
 * screens don't each wait for a new connection. Errors are ignored: a real request reports them.
 */
export async function warmDatabase(connections = WARM_CONNECTIONS) {
  try {
    await Promise.all(Array.from({ length: connections }, () => client`SELECT 1`));
    return true;
  } catch {
    return false;
  }
}

// A screen asks for 6 to 8 things at once, each on its own connection; a new connection to a cloud
// database costs 1 to 2 s. Keep this many open (docs/ai-hiring/21 §11).
const WARM_CONNECTIONS = 6;
// Neon suspends a database after 5 idle minutes, and waking it costs about 6 s on the next click.
const KEEP_AWAKE_MS = 4 * 60 * 1000;

/** Keep a cloud database awake (and the warm connections open) while this server runs. Off for a local database or with DB_KEEP_AWAKE=false. */
export function keepDatabaseAwake(env = process.env) {
  const g = globalThis as unknown as { dbKeepAwake?: ReturnType<typeof setInterval> };
  if (g.dbKeepAwake || env.DATABASE_SSL === 'false' || env.DB_KEEP_AWAKE === 'false') return false;
  g.dbKeepAwake = setInterval(() => { warmDatabase(); }, KEEP_AWAKE_MS);
  g.dbKeepAwake.unref?.();
  return true;
}

// Test the database connection
export async function testConnection() {
  try {
    await client`SELECT 1`;
    console.log('Database connection successful');
    return true;
  } catch (error) {
    console.error('Database connection failed:', error);
    return false;
  }
}

// Initialize database with migrations
export async function initializeDatabase() {
  try {
    await migrate(db, { migrationsFolder: './drizzle' });
    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Database initialization failed:', error);
    throw error;
  }
}

// Close the connection (call this when shutting down the app)
export async function closeConnection() {
  await client.end();
}
