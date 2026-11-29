/** CLI entry point for explicitly resetting the learning schema on a selected database. */
import { realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { getDbClient } from '../src/lib/db';
import { authorizeLearningReset, LearningResetRefusal, resetLearningStorage } from '../src/lib/learning/reset';

/**
 * Derives a noncredential reset identifier from an explicitly configured database URL.
 *
 * @param url - The configured database URL.
 * @returns The canonical local file identity or the Turso database hostname.
 */
async function configuredTarget(url: string): Promise<{ identity: string; remote: boolean }> {
  if (url.startsWith('file:') && !/[?#%]/.test(url)) {
    const path = url.startsWith('file://') ? fileURLToPath(url) : resolve(url.slice(5));
    const file = await realpath(path);
    return { identity: `file:${file}`, remote: false };
  }

  // Restrict remote resets to direct Turso endpoints with no routing or credential overrides.
  const remote = /^(?:libsql|https):\/\/([a-z0-9][a-z0-9-]*\.turso\.io)\/?$/i.exec(url);
  if (remote) return { identity: remote[1].toLowerCase(), remote: true };

  throw new LearningResetRefusal('The configured database has no supported reset target identifier.');
}

/** Validates reset flags and database identity, then invokes the learning-only reset. */
async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      target: { type: 'string' },
      confirm: { type: 'string' },
      'allow-production': { type: 'boolean', default: false },
    },
  });
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new LearningResetRefusal('Set TURSO_DATABASE_URL to the intended database before resetting.');

  const target = await configuredTarget(url);
  const configuredEnvironment = process.env.ENVIRONMENT ?? '';
  const authorization = {
    expectedTarget: values.target ?? '',
    actualTarget: target.identity,
    confirmation: values.confirm ?? '',
    allowProduction: values['allow-production'],
    environment: configuredEnvironment,
  };
  authorizeLearningReset(authorization);
  // A hostname or mutable environment label cannot prove that a remote database is nonproduction.
  if (target.remote) authorizeLearningReset({ ...authorization, environment: 'prd' });

  const db = getDbClient();
  try {
    if (!target.remote) {
      const result = await db.execute('PRAGMA database_list');
      const file = result.rows.find(({ name }) => name === 'main')?.file;
      if (typeof file !== 'string' || !file || `file:${await realpath(file)}` !== target.identity) {
        throw new LearningResetRefusal('The connected database does not match the selected file.');
      }
    }
    await resetLearningStorage(db, authorization);
  } finally {
    db.close();
  }
  console.log('Learning reset completed.');
}

main().catch((error: unknown) => {
  console.error(error instanceof LearningResetRefusal ? error.message : 'Learning reset failed. Verify the arguments and database configuration.');
  process.exitCode = 1;
});
