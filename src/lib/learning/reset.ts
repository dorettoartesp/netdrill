import type { Client } from '@libsql/client';
import { LEARNING_SCHEMA_VERSION, LEARNING_TABLES, readLearningSchemaVersion } from './storage';

/** Confirmation bound to the learning reset operation. */
export const LEARNING_RESET_CONFIRMATION = 'RESET-NETDRILL-V2';

/** Operator-supplied reset intent and target identity derived from the connected configuration. */
export interface LearningResetAuthorization {
  expectedTarget: string;
  actualTarget: string;
  confirmation: string;
  allowProduction: boolean;
  environment: string;
}

/** A reset refusal whose message contains no connection details and can be printed by the CLI. */
export class LearningResetRefusal extends Error {}

/**
 * Requires explicit authorization for the identified target before any destructive operation.
 *
 * @param authorization - Operator confirmation and the independently resolved target identity.
 * @throws {LearningResetRefusal} If the confirmation, target or environment does not authorize a reset.
 */
export function authorizeLearningReset(authorization: LearningResetAuthorization): void {
  const { expectedTarget, actualTarget, confirmation, allowProduction, environment } = authorization;
  if (confirmation !== LEARNING_RESET_CONFIRMATION) {
    throw new LearningResetRefusal('The learning reset confirmation is missing or invalid.');
  }
  if (!expectedTarget.trim() || expectedTarget !== actualTarget) {
    throw new LearningResetRefusal('The requested target does not match the configured database.');
  }
  if (!['local', 'dev', 'hml', 'prd', 'production'].includes(environment)) {
    throw new LearningResetRefusal('The reset environment is missing or unrecognized.');
  }
  if ((environment === 'prd' || environment === 'production') && allowProduction !== true) {
    throw new LearningResetRefusal('This target requires explicit authorization with --allow-production.');
  }
}

/**
 * Drops only the learning storage allowlist in one write batch after validating reset intent.
 *
 * @param db - The client connected to the independently identified target.
 * @param authorization - The operator confirmation and verified target configuration.
 * @throws If authorization fails, the schema is unrecognized, or a non-learning table references it.
 */
export async function resetLearningStorage(db: Client, authorization: LearningResetAuthorization): Promise<void> {
  authorizeLearningReset(authorization);

  const tables = LEARNING_TABLES.map(() => '?').join(', ');
  const owned = await db.execute({
    sql: `SELECT 1 FROM main.sqlite_schema WHERE type = 'table' AND lower(name) IN (${tables}) LIMIT 1`,
    args: [...LEARNING_TABLES],
  });
  if (owned.rows.length === 0) return;
  if (await readLearningSchemaVersion(db) !== LEARNING_SCHEMA_VERSION) {
    throw new LearningResetRefusal('The existing learning schema version is unsupported.');
  }

  try {
    await db.batch([
      `CREATE TABLE main.netdrill_learning_reset_guard (
        supported INTEGER CONSTRAINT learning_schema_ownership CHECK (supported = 1),
        independent INTEGER CONSTRAINT external_learning_foreign_key CHECK (independent = 1)
      )`,
      {
        sql: `INSERT INTO main.netdrill_learning_reset_guard
          SELECT EXISTS(SELECT 1 FROM main.learning_schema_meta WHERE key = 'version' AND value = ?),
            NOT EXISTS(
              SELECT 1 FROM main.sqlite_schema AS objects
              JOIN pragma_foreign_key_list(objects.name, 'main') AS references_to
              WHERE objects.type = 'table'
                AND lower(objects.name) NOT IN (${tables})
                AND lower(references_to."table") IN (${tables})
            )`,
        args: [LEARNING_SCHEMA_VERSION, ...LEARNING_TABLES, ...LEARNING_TABLES],
      },
      ...LEARNING_TABLES.map((table) => `DROP TABLE IF EXISTS main.${table}`),
      'DROP TABLE main.netdrill_learning_reset_guard',
    ], 'write');
  } catch (error) {
    if (error instanceof Error && error.message.includes('external_learning_foreign_key')) {
      throw new LearningResetRefusal('A foreign key outside learning storage references a learning table.');
    }
    if (error instanceof Error && error.message.includes('learning_schema_ownership')) {
      throw new LearningResetRefusal('The existing learning schema version is unsupported.');
    }
    throw error;
  }
}
