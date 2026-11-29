/**
 * Writes both authoring JSON Schemas under docs/api.
 * Run after changing either content contract with `npm run content:schema`.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { packJsonSchema } from '../src/lib/content/schema';
import { learningPackJsonSchema } from '../src/lib/learning/content';

for (const [filename, schema] of [
  ['pack.schema.json', packJsonSchema()],
  ['learning-pack.schema.json', learningPackJsonSchema()],
] as const) {
  const target = join(process.cwd(), 'docs', 'api', filename);
  writeFileSync(target, `${JSON.stringify(schema, null, 2)}\n`);
  console.log(`Wrote ${target}`);
}
