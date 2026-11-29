import type { Command, ContentIssue, EntityKind, LearningPack } from './content';

/** A persisted catalog record with its original validated content body. */
export interface LearningEntity {
  /** The topic slug or a globally stable, topic-prefixed entity ID. */
  id: string;
  /** The record's content kind. */
  kind: EntityKind;
  /** The slug of the topic owning the record. */
  topic: string;
  /** The stored body. Catalog records come from previously parsed packs. */
  body: unknown;
}

/** Maps stored entity kinds to the corresponding authoring collections. */
export const learningCollections = {
  module: 'modules', lesson: 'lessons', competency: 'competencies', concept: 'concepts',
  command: 'commands', procedure: 'procedures', exercise: 'exercises', source: 'sources',
} as const;

type CollectionKind = keyof typeof learningCollections;
type LocatedEntity = Omit<LearningEntity, 'kind' | 'body'> & { path: string } & (
  { kind: 'topic'; body: LearningPack['topic'] } |
  { [Kind in CollectionKind]: { kind: Kind; body: LearningPack[(typeof learningCollections)[Kind]][number] } }[CollectionKind]
);

/** Locates each parsed record at its authored field path. */
function locateEntities(pack: LearningPack): LocatedEntity[] {
  const topic = pack.topic.slug;
  const records: LocatedEntity[] = [{ id: topic, kind: 'topic', topic, body: pack.topic, path: 'topic' }];
  for (const kind of Object.keys(learningCollections) as CollectionKind[]) {
    const collection = learningCollections[kind];
    pack[collection].forEach((body, index) => {
      records.push({ id: body.id, kind, topic, body, path: `${collection}[${index}]` } as LocatedEntity);
    });
  }
  return records;
}

/**
 * Projects a validated pack into catalog records.
 *
 * @param pack - The structurally validated learning pack.
 * @returns Records keyed by the topic slug or authored entity ID.
 */
export function collectEntities(pack: LearningPack): LearningEntity[] {
  return locateEntities(pack).map(({ id, kind, topic, body }) => ({ id, kind, topic, body }));
}

interface Edge {
  /** The target ID within the graph. */
  target: string;
  /** The path of the authored reference. */
  path: string;
}

type Graph = ReadonlyMap<string, readonly Edge[]>;

/**
 * Visits graph edges, reporting the path around every encountered cycle.
 * The explicit stack avoids recursion limits with large packs.
 */
function walkGraph(
  graph: Graph,
  roots: readonly string[],
  completed: Set<string>,
  reportCycle: (edges: readonly Edge[]) => void,
): void {
  const active = new Map<string, number>();
  for (const root of roots) {
    if (completed.has(root)) continue;
    const stack: { id: string; edges: Iterator<Edge>; incoming?: Edge }[] = [
      { id: root, edges: (graph.get(root) ?? []).values() },
    ];
    active.set(root, 0);
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const edge: Edge | undefined = frame.edges.next().value;
      if (!edge) {
        stack.pop();
        active.delete(frame.id);
        completed.add(frame.id);
        continue;
      }
      const start = active.get(edge.target);
      if (start !== undefined) {
        const cycle = stack.slice(start + 1).map(({ incoming }) => incoming!);
        reportCycle([...cycle, edge]);
      } else if (!completed.has(edge.target)) {
        active.set(edge.target, stack.length);
        stack.push({ id: edge.target, edges: (graph.get(edge.target) ?? []).values(), incoming: edge });
      }
    }
  }
}

const instructionalKinds: readonly EntityKind[] = ['module', 'lesson', 'competency', 'concept', 'command', 'procedure'];

/**
 * Validates typed references, prerequisite graphs and simulated scenario paths
 * against the catalog that would result from importing the pack.
 *
 * @param pack - The structurally validated incoming learning pack.
 * @param existing - Catalog records stored from previously validated packs.
 * @param onLink - Optional consumer of resolved cross-entity relationships.
 * @returns Path-specific errors that prevent importing the pack.
 */
export function validateReferences(
  pack: LearningPack,
  existing: ReadonlyMap<string, LearningEntity>,
  onLink?: (fromId: string, toId: string, relation: string) => void,
): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const incoming = locateEntities(pack);
  const catalog = new Map(incoming.map((record) => [record.id, record]));
  const prerequisites = new Map<string, Edge[]>();

  /** Adds a semantic error to the report. */
  const report = (path: string, code: string, message: string) => {
    issues.push({ path, code, message });
  };

  for (const record of incoming) {
    const previous = existing.get(record.id);
    if (previous && (previous.kind !== record.kind || previous.topic !== record.topic)) {
      const field = record.kind === 'topic' ? 'slug' : 'id';
      report(`${record.path}.${field}`, 'identity-conflict', `Catalog ID "${record.id}" already belongs to a different kind or topic.`);
    }
  }
  for (const [id, record] of Array.from(existing)) {
    if (!catalog.has(id)) {
      catalog.set(id, { ...record, path: `catalog[${id}]` } as LocatedEntity);
    }
  }

  /** Indexes command options, arguments, examples or scenario steps by local ID. */
  function indexLocal<T extends { id: string }>(items: readonly T[], path: string): Map<string, T> {
    const index = new Map<string, T>();
    items.forEach((item, position) => {
      if (index.has(item.id)) {
        report(`${path}[${position}].id`, 'duplicate-local-id', `Duplicate local ID "${item.id}".`);
      } else {
        index.set(item.id, item);
      }
    });
    return index;
  }

  const commandLocals = new Map<string, {
    flags: ReadonlyMap<string, Command['flags'][number]>;
    arguments: ReadonlyMap<string, Command['arguments'][number]>;
    examples: ReadonlyMap<string, Command['examples'][number]>;
  }>();
  for (const { id, kind, body, path } of Array.from(catalog.values())) {
    if (kind !== 'command') continue;
    commandLocals.set(id, {
      flags: indexLocal(body.flags, `${path}.flags`),
      arguments: indexLocal(body.arguments, `${path}.arguments`),
      examples: indexLocal(body.examples, `${path}.examples`),
    });
  }

  /** Checks whether an ID is defined within the referenced command. */
  const checkLocal = (ids: ReadonlyMap<string, unknown>, id: string, path: string) => {
    if (!ids.has(id)) report(path, 'unknown-reference', `Unknown local reference "${id}".`);
  };

  for (const { id, kind, body, path } of Array.from(catalog.values())) {
    /** Finds an entity of an expected kind or records the failed reference. */
    const check = (targetId: string, field: string, ...kinds: EntityKind[]): LocatedEntity | undefined => {
      const record = catalog.get(targetId);
      if (!record) {
        report(field, 'unknown-reference', `Unknown reference "${targetId}".`);
      } else if (!kinds.includes(record.kind)) {
        report(field, 'wrong-reference-kind', `Expected ${kinds.join(' or ')}, but "${targetId}" is ${record.kind}.`);
      } else {
        onLink?.(id, targetId, field.slice(path.length + 1).split(/[.\[]/, 1)[0]);
        return record;
      }
    };

    /** Checks a list of references and returns its resolved edges. */
    const checkList = (ids: readonly string[] | undefined, path: string, ...kinds: EntityKind[]): Edge[] => {
      const edges: Edge[] = [];
      ids?.forEach((target, index) => {
        const field = `${path}[${index}]`;
        if (check(target, field, ...kinds)) edges.push({ target, path: field });
      });
      return edges;
    };

    switch (kind) {
      case 'module':
        body.lessonIds.forEach((lessonId, index) => {
          const field = `${path}.lessonIds[${index}]`;
          const lesson = check(lessonId, field, 'lesson');
          if (lesson?.kind === 'lesson' && lesson.body.moduleId !== id) {
            report(field, 'module-mismatch', `Lesson "${lessonId}" belongs to module "${lesson.body.moduleId}".`);
          }
        });
        break;
      case 'lesson':
        check(body.moduleId, `${path}.moduleId`, 'module');
        prerequisites.set(id, checkList(body.prerequisiteIds, `${path}.prerequisiteIds`, 'lesson'));
        checkList(body.competencyIds, `${path}.competencyIds`, 'competency');
        checkList(body.conceptIds, `${path}.conceptIds`, 'concept');
        checkList(body.commandIds, `${path}.commandIds`, 'command');
        checkList(body.exerciseIds, `${path}.exerciseIds`, 'exercise');
        body.sections?.forEach((section, index) => {
          const sectionPath = `${path}.sections[${index}]`;
          switch (section.type) {
            case 'concept':
              check(section.conceptId, `${sectionPath}.conceptId`, 'concept');
              break;
            case 'procedure':
              check(section.procedureId, `${sectionPath}.procedureId`, 'procedure');
              break;
            case 'practice':
              check(section.exerciseId, `${sectionPath}.exerciseId`, 'exercise');
              break;
            case 'worked-example':
              if (check(section.commandId, `${sectionPath}.commandId`, 'command')) {
                checkLocal(commandLocals.get(section.commandId)!.examples, section.exampleId, `${sectionPath}.exampleId`);
              }
              break;
          }
        });
        break;
      case 'competency':
        prerequisites.set(id, checkList(body.prerequisiteIds, `${path}.prerequisiteIds`, 'competency'));
        break;
      case 'command':
        checkList(body.sourceIds, `${path}.sourceIds`, 'source');
        checkList(body.conceptIds, `${path}.conceptIds`, 'concept');
        body.flags.forEach(({ argumentId }, index) => {
          if (argumentId) checkLocal(commandLocals.get(id)!.arguments, argumentId, `${path}.flags[${index}].argumentId`);
        });
        body.examples.forEach((example, exampleIndex) => {
          example.tokens.forEach((token, tokenIndex) => {
            if (token.type === 'literal') return;
            const tokenPath = `${path}.examples[${exampleIndex}].tokens[${tokenIndex}]`;
            if (token.commandId && !check(token.commandId, `${tokenPath}.commandId`, 'command')) return;
            const locals = commandLocals.get(token.commandId ?? id)!;
            checkLocal(token.type === 'flag' ? locals.flags : locals.arguments, token.id, `${tokenPath}.id`);
          });
        });
        break;
      case 'concept':
      case 'procedure':
        checkList(body.sourceIds, `${path}.sourceIds`, 'source');
        break;
      case 'exercise':
        checkList(body.competencyIds, `${path}.competencyIds`, 'competency');
        checkList(body.learningIds, `${path}.learningIds`, ...instructionalKinds);
        if (body.type === 'troubleshooting') {
          const steps = indexLocal(body.steps, `${path}.steps`);
          const graph = new Map<string, Edge[]>();
          body.steps.forEach((step, index) => {
            const edges: Edge[] = [];
            for (const outcome of ['onCorrect', 'onIncorrect'] as const) {
              const transition = step[outcome];
              if (transition.type !== 'continue') continue;
              const field = `${path}.steps[${index}].${outcome}.nextStepId`;
              checkLocal(steps, transition.nextStepId, field);
              if (steps.has(transition.nextStepId)) edges.push({ target: transition.nextStepId, path: field });
            }
            if (!graph.has(step.id)) graph.set(step.id, edges);
          });

          const visited = new Set<string>();
          const cycle = (edges: readonly Edge[]) => {
            report(edges[edges.length - 1].path, 'scenario-cycle', 'Troubleshooting outcomes must terminate without revisiting a step.');
          };
          walkGraph(graph, [body.steps[0].id], visited, cycle);
          body.steps.forEach((step, index) => {
            if (!visited.has(step.id)) {
              report(`${path}.steps[${index}].id`, 'unreachable-step', `Step "${step.id}" cannot be reached from the first step.`);
            }
          });
          walkGraph(graph, Array.from(graph.keys()), visited, cycle);
        }
        break;
    }
  }

  walkGraph(prerequisites, Array.from(prerequisites.keys()), new Set(), (edges) => {
    const edge = edges.find(({ path }) => !path.startsWith('catalog[')) ?? edges[edges.length - 1];
    report(edge.path, 'prerequisite-cycle', 'Prerequisites must form an acyclic graph.');
  });
  return issues;
}
