import type { Client } from '@libsql/client';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getDbClient } from '../src/lib/db';
import { importLearningPack } from '../src/lib/learning/import';

/** An authored pack error containing only safe validation details. */
class LearningSeedError extends Error {}

/**
 * Imports each JSON pack in filename order using the learning catalog importer.
 *
 * @param db - The configured durable database.
 * @param dir - The directory containing authored v2 packs.
 * @returns The number of packs and submitted entities, including unchanged records.
 */
export async function seedLearningContent(db: Client, dir: string): Promise<{ packs: number; entities: number }> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map(({ name }) => name).sort();
  let entities = 0;
  for (const file of files) {
    const input = await readFile(join(dir, file), 'utf8');
    let raw: unknown;
    try {
      raw = JSON.parse(input);
    } catch {
      throw new LearningSeedError(`${file}: Invalid JSON.`);
    }
    const result = await importLearningPack(db, raw, { dryRun: false });
    if (!result.ok) {
      if (result.issues.some(({ code }) => code === 'storage-failure')) {
        throw new Error('Learning storage could not be updated.');
      }
      const issues = result.issues.map(({ path, code }) => `${path || '(pack)'} (${code})`).join(', ');
      throw new LearningSeedError(`${file}: ${issues}`);
    }
    entities += result.summary.created + result.summary.updated + result.summary.unchanged;
  }
  return { packs: files.length, entities };
}

/** Seeds the bundled learning pack into the configured database and reports counts. */
async function main(): Promise<void> {
  const db = getDbClient();
  try {
    const { packs, entities } = await seedLearningContent(db, join(process.cwd(), 'content/v2'));
    console.log(`Learning seed completed. Packs: ${packs}. Submitted entities: ${entities}.`);
  } finally {
    db.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error('Learning seed failed.', error instanceof LearningSeedError ? error.message : 'Check the content and database configuration.');
    process.exitCode = 1;
  });
}
