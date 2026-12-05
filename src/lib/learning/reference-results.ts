import type { ReferenceResult } from '@/components/learning/ReferenceView';
import type { Client } from '@libsql/client';
import { listLearningEntities, searchReference } from './catalog';
import type { Command, LearningPack } from './content';

/** Loads only public reference list metadata. */
export async function getReferenceResults(db: Client, query: string, topic?: string) {
  const records = query.trim() ? await searchReference(db, query) : (await Promise.all(
    (['command', 'concept', 'procedure'] as const).map((kind) => listLearningEntities(db, { kind })),
  )).flat();
  return records.filter(record => !topic || record.topic === topic).flatMap<ReferenceResult>(({ id, kind, body }) => {
    if (kind === 'command') return [{ id, kind, label: (body as Command).name }];
    if (kind === 'concept' || kind === 'procedure') return [{ id, kind, label: (body as LearningPack['concepts'][number] | LearningPack['procedures'][number]).title }];
    return [];
  });
}
