import React from 'react';
import { requirePageSession } from '@/lib/learning/page-session';
import { PackImport } from '@/components/learning/PackImport';
import { buildLearningAuthoringPrompt } from '@/lib/learning/authoring';
import schema from '../../../../docs/api/learning-pack.schema.json';

/** Shows v2 authoring tools within the authenticated learning layout. */
export default async function ImportPage() {
  await requirePageSession();
  return <PackImport prompt={buildLearningAuthoringPrompt()} schema={JSON.stringify(schema, null, 2)} />;
}
