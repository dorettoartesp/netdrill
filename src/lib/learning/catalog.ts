import type { Client, InStatement, Row, Transaction } from '@libsql/client';
import type { EntityKind } from './content';
import type { LearningEntity } from './references';

export type { LearningEntity } from './references';

const ENTITY_COLUMNS = 'id, kind, topic, body';

/** Decodes an entity that was validated before import. */
function decodeEntity(row: Row): LearningEntity {
  return {
    id: String(row.id),
    kind: row.kind as EntityKind,
    topic: String(row.topic),
    body: JSON.parse(String(row.body)),
  };
}

/**
 * Retrieves one authored catalog record by its globally stable ID.
 *
 * @param db - Initialized learning storage.
 * @param id - The topic slug or entity ID.
 * @returns The record or null if the ID is absent.
 */
export async function getLearningEntity(db: Client, id: string): Promise<LearningEntity | null> {
  const { rows } = await db.execute({
    sql: `SELECT ${ENTITY_COLUMNS} FROM main.learning_entities WHERE id = ?`,
    args: [id],
  });
  return rows.length ? decodeEntity(rows[0]) : null;
}

/**
 * Lists catalog records in stable topic, kind and authored position order.
 *
 * @param db - Initialized learning storage or a transaction on that storage.
 * @param filter - Optional exact topic and kind constraints.
 * @returns Matching records with stable IDs breaking position ties.
 */
export async function listLearningEntities(
  db: Pick<Transaction, 'execute'>,
  filter: { topic?: string; kind?: EntityKind },
): Promise<LearningEntity[]> {
  const predicates: string[] = [];
  const args: string[] = [];
  for (const field of ['topic', 'kind'] as const) {
    if (filter[field] !== undefined) {
      predicates.push(`${field} = ?`);
      args.push(filter[field]);
    }
  }
  const where = predicates.length ? `WHERE ${predicates.join(' AND ')}` : '';
  const { rows } = await db.execute({
    sql: `SELECT ${ENTITY_COLUMNS} FROM main.learning_entities ${where}
      ORDER BY topic, kind, json_extract(body, '$.position'), id`,
    args,
  } satisfies InStatement);
  return rows.map(decodeEntity);
}

/**
 * Searches the authored text of concepts, commands and procedures.
 *
 * @param db - Initialized learning storage.
 * @param query - Case-insensitive literal substring, with surrounding whitespace ignored.
 * @returns Reference records in stable order. Empty queries produce no results.
 */
export async function searchReference(db: Client, query: string): Promise<LearningEntity[]> {
  const term = query.trim().toLowerCase();
  if (!term) return [];

  const { rows } = await db.execute({
    sql: `SELECT ${ENTITY_COLUMNS} FROM main.learning_entities
      WHERE kind IN ('command', 'concept', 'procedure') AND EXISTS (
        SELECT 1 FROM json_tree(learning_entities.body) AS content
        WHERE content.type = 'text' AND instr(lower(content.value), ?) > 0
      )
      ORDER BY topic, kind, id`,
    args: [term],
  });
  return rows.map(decodeEntity);
}
