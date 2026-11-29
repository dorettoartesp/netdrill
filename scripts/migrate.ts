/**
 * Standalone database migration runner.
 * Applies all DDL schema statements to the configured libSQL/Turso database.
 */
import { getDbClient } from '../src/lib/db';
import { LegacySchemaRefusal, runMigrations } from '../src/lib/migrate';

/** Initializes the configured command-centric database and closes its connection. */
async function main(): Promise<void> {
  console.log('Executing database schema migrations...');
  const db = getDbClient();
  try {
    await runMigrations(db);
  } finally {
    db.close();
  }
  console.log('Migrations completed successfully.');
}

main().catch((error: unknown) => {
  console.error(error instanceof LegacySchemaRefusal ? error.message : 'Migration failed. Verify the database configuration.');
  process.exitCode = 1;
});
