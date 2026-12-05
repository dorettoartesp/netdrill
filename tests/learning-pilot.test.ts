import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { getDbClient } from '@/lib/db';
import { learningPackJsonSchema, parseLearningPack } from '@/lib/learning/content';
import { buildLearningAuthoringPrompt } from '@/lib/learning/authoring';
import { seedLearningContent } from '../scripts/seed-learning';
import { auditLearningPack } from '@/lib/learning/editorial';
import { collectEntities, validateReferences } from '@/lib/learning/references';

const pilotDirectory = 'content/v2';

/** Reads and parses the shipped pilot. */
function readPilot() {
  const result = parseLearningPack(JSON.parse(readFileSync(join(pilotDirectory, 'linux-networking.json'), 'utf8')));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.pack;
}

it('validates the pilot structurally, semantically and editorially', () => {
  const pilot = readPilot();
  expect(pilot.modules).toHaveLength(3);
  expect(pilot.lessons).toHaveLength(9);
  expect(validateReferences(pilot, new Map())).toEqual([]);
  expect(auditLearningPack(pilot)).toEqual([]);
});

it('assesses every competency without guided typing', () => {
  const { competencies, exercises } = readPilot();
  const unaided = exercises.filter(({ type }) => type !== 'guided-typing');
  expect(new Set(unaided.flatMap(({ competencyIds }) => competencyIds)))
    .toEqual(new Set(competencies.map(({ id }) => id)));
});

it('requires composing a local port and state filter from recall', () => {
  const { exercises } = readPilot();
  const filtering = exercises.find(({ id }) => id === 'linux.recall-established-port');
  expect(filtering).toMatchObject({
    type: 'command-recall', competencyIds: ['linux.filter-sockets'],
    answer: { canonical: "ss -tn state established 'sport = :18080'" },
  });
});

it('assesses wildcard, concrete interface and loopback binds from observation', () => {
  const bind = readPilot().exercises.find(({ id }) => id === 'linux.interpret-bind-scope');
  expect(bind).toMatchObject({
    type: 'output-interpretation', competencyIds: ['linux.distinguish-binds'],
    answer: { correctOptionId: 'wildcard' },
  });
  if (bind?.type !== 'output-interpretation') throw new Error('Missing bind interpretation.');
  for (const address of ['127.0.0.1', '0.0.0.0', '192.0.2.10']) {
    expect(bind.observation).toContain(address);
  }
});

it('represents all eight exercise types and a multiline typed response', () => {
  const { exercises } = readPilot();
  expect(new Set(exercises.map(({ type }) => type))).toEqual(new Set([
    'concept-recall', 'flag-recall', 'guided-typing', 'command-recall',
    'fill-argument', 'command-correction', 'output-interpretation', 'troubleshooting',
  ]));
  expect(exercises.some((item) =>
    'answer' in item && 'canonical' in item.answer && item.answer.canonical.includes('\n'),
  )).toBe(true);

  const scenario = exercises.find(({ type }) => type === 'troubleshooting');
  if (scenario?.type !== 'troubleshooting') throw new Error('Missing troubleshooting scenario.');
  expect(scenario.steps.length).toBeGreaterThanOrEqual(2);
  expect(scenario.steps.at(-1)?.onCorrect).toMatchObject({ type: 'complete', success: true });
  expect(exercises.every(({ executionMode }) => executionMode === 'simulated')).toBe(true);
});

it('resolves every authored example token binding and progresses through distinct examples', () => {
  const { commands } = readPilot();
  expect(commands.slice(0, 2).map(({ name }) => name)).toEqual(['ss', 'lsof']);
  const byId = new Map(commands.map((command) => [command.id, command]));
  for (const command of commands) {
    const distinct = new Set(command.examples.map((example) => example.command)).size;
    if (!command.exampleCountRationale) expect(distinct).toBeGreaterThanOrEqual(8);
    expect(distinct).toBeGreaterThanOrEqual(3);
    expect(command.examples[0].difficulty).toBe('foundation');
    expect(command.examples.at(-1)?.difficulty).toBe('advanced');
    expect(command.useCases.length).toBeGreaterThanOrEqual(3);
    expect(command.pitfalls.length).toBeGreaterThanOrEqual(3);
    for (const { tokens, output } of command.examples) {
      expect(['simulated', 'no-output']).toContain(output.type);
      for (const token of tokens) {
        if (token.type === 'literal') continue;
        const owner = byId.get(token.commandId ?? command.id);
        const records = token.type === 'flag' ? owner?.flags : owner?.arguments;
        expect(records?.some(({ id }) => id === token.id)).toBe(true);
      }
    }
  }
});

/** Returns the lesson and its exercises, failing when the lesson is absent. */
function readLesson(id: string) {
  const pack = readPilot();
  const lesson = pack.lessons.find((item) => item.id === id);
  if (!lesson) throw new Error(`Missing lesson ${id}.`);
  const exercises = pack.exercises.filter((item) => lesson.exerciseIds.includes(item.id));
  return { pack, lesson, exercises };
}

it('adds the process inspection lesson with three assessed competencies', () => {
  const { pack, lesson, exercises } = readLesson('linux.process-inspection');
  expect(pack.modules.find(({ id }) => id === 'linux.processes')?.lessonIds).toEqual(['linux.process-inspection']);
  expect(lesson).toMatchObject({ moduleId: 'linux.processes', difficulty: 'foundation', prerequisiteIds: [] });
  expect(lesson.competencyIds).toEqual(['linux.list-processes', 'linux.find-process-by-name', 'linux.signal-process']);
  expect(lesson.commandIds).toEqual(['linux.ps', 'linux.pgrep', 'linux.kill']);
  expect(exercises.length).toBeGreaterThanOrEqual(6);
  expect(exercises.length).toBeLessThanOrEqual(8);
  const unaided = exercises.filter(({ type }) => type !== 'guided-typing');
  expect(new Set(unaided.flatMap(({ competencyIds }) => competencyIds))).toEqual(new Set(lesson.competencyIds));
  const types = new Set(exercises.map(({ type }) => type));
  for (const type of ['guided-typing', 'command-recall', 'flag-recall', 'concept-recall'] as const) {
    expect(types.has(type)).toBe(true);
  }
  expect(exercises.find(({ id }) => id === 'linux.recall-kill-default-signal')).toMatchObject({
    type: 'concept-recall', answer: { kind: 'choice', correctOptionId: 'sigterm' },
  });
});

it('adds the addresses and routes lesson covering the remaining exercise types', () => {
  const { pack, lesson, exercises } = readLesson('linux.addresses-routes');
  expect(pack.modules.find(({ id }) => id === 'linux.networking')?.lessonIds.slice(0, 2))
    .toEqual(['linux.socket-inspection', 'linux.addresses-routes']);
  expect(lesson).toMatchObject({ moduleId: 'linux.networking', position: 1, difficulty: 'foundation', prerequisiteIds: [] });
  expect(lesson.competencyIds).toEqual(['linux.read-addresses', 'linux.read-routes', 'linux.diagnose-no-route']);
  expect(lesson.commandIds).toEqual(['linux.ip']);
  expect(exercises.length).toBeGreaterThanOrEqual(6);
  expect(exercises.length).toBeLessThanOrEqual(8);
  const unaided = exercises.filter(({ type }) => type !== 'guided-typing');
  expect(new Set(unaided.flatMap(({ competencyIds }) => competencyIds))).toEqual(new Set(lesson.competencyIds));
  const types = new Set(exercises.map(({ type }) => type));
  for (const type of ['fill-argument', 'command-correction', 'output-interpretation', 'troubleshooting'] as const) {
    expect(types.has(type)).toBe(true);
  }
  const choice = exercises.find(({ type, answer }: { type: string; answer?: unknown }) =>
    type === 'output-interpretation' && (answer as { kind?: string } | undefined)?.kind === 'choice');
  if (choice?.type !== 'output-interpretation' || !('options' in choice.answer)) throw new Error('Missing route choice.');
  expect(choice.answer.options.length).toBeGreaterThanOrEqual(3);
  const scenario = exercises.find(({ type }) => type === 'troubleshooting');
  if (scenario?.type !== 'troubleshooting') throw new Error('Missing troubleshooting scenario.');
  expect(scenario.steps.length).toBeGreaterThanOrEqual(2);
  expect(scenario.steps.at(-1)?.onCorrect).toMatchObject({ type: 'complete', success: true });
});

/** Returns every accepted answer form of a typed exercise. */
function accepted(id: string): string[] {
  const item = readPilot().exercises.find((entry) => entry.id === id);
  if (!item || !('answer' in item) || !('canonical' in item.answer)) throw new Error(`Missing typed exercise ${id}.`);
  return [item.answer.canonical, ...item.answer.alternatives];
}

/** Exercise types answered by typing a command or argument. */
const typedTypes = new Set(['guided-typing', 'command-recall', 'flag-recall', 'fill-argument', 'command-correction']);

/** Asserts the shared shape of a muscle-memory lesson and returns its exercises. */
function expectTypedLesson(id: string, opts: {
  moduleId: string; position: number; difficulty: 'foundation' | 'intermediate';
  prerequisiteIds: string[]; competencyIds: string[]; commandIds: string[];
}) {
  const { pack, lesson, exercises } = readLesson(id);
  const { commandIds, ...placement } = opts;
  expect(lesson).toMatchObject(placement);
  if (commandIds.length) expect(lesson.commandIds).toEqual(commandIds);
  expect(pack.modules.find(({ id: moduleId }) => moduleId === opts.moduleId)?.lessonIds[opts.position]).toBe(id);
  expect(exercises.length).toBeGreaterThanOrEqual(6);
  expect(exercises.length).toBeLessThanOrEqual(8);
  const typed = exercises.filter(({ type }) => typedTypes.has(type));
  expect(typed.length / exercises.length).toBeGreaterThanOrEqual(0.75);
  for (const item of typed) {
    if (!('answer' in item) || !('normalization' in item.answer)) throw new Error(`Untyped answer ${item.id}.`);
    expect(item.answer.normalization).toBe('trim');
  }
  const unaided = exercises.filter(({ type }) => type !== 'guided-typing');
  expect(new Set(unaided.flatMap(({ competencyIds }) => competencyIds))).toEqual(new Set(opts.competencyIds));
  return { pack, lesson, exercises };
}

/** Asserts that every listed form is accepted for each exercise. */
function expectAccepted(expectations: Record<string, string[]>) {
  for (const [id, forms] of Object.entries(expectations)) {
    for (const form of forms) expect(accepted(id)).toContain(form);
  }
}

it('accepts equivalent command forms a learner may type on a phone', () => {
  const { exercises } = readPilot();
  const expectations: Record<string, string[]> = {
    'linux.correct-route-get': ['ip r get 192.0.2.10', 'ip route get to 192.0.2.10', 'ip -4 route get 192.0.2.10'],
    'linux.recall-ip-default': ['ip r show default', 'ip r list default', 'ip -4 r list default'],
    'linux.recall-pgrep-exact': ['pgrep --exact --list-full nginx', 'pgrep --list-full --exact nginx'],
    'linux.recall-kill-term': ['kill --signal TERM 4310', 'kill -s 15 4310'],
    'linux.recall-ps-columns': ['ps -o pid,ppid,stat,cmd --pid 4317', 'ps --pid 4317 -o pid,ppid,stat,cmd'],
  };
  for (const [id, forms] of Object.entries(expectations)) {
    for (const form of forms) expect(accepted(id)).toContain(form);
  }
  const correction = exercises.find(({ id }) => id === 'linux.correct-route-get');
  expect(correction?.explanation).not.toContain('lists routes that match the given prefix');
});

it('uses only documentation addresses and names', () => {
  const pack = JSON.parse(readFileSync(join(pilotDirectory, 'linux-networking.json'), 'utf8'));
  /** Collects every string value in authored content. */
  const strings = (value: unknown): string[] => typeof value === 'string' ? [value]
    : Array.isArray(value) ? value.flatMap(strings)
    : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
  const text = strings({ ...pack, sources: [] }).join('\n');
  const documentation = [/^127\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^192\.0\.2\./, /^198\.51\.100\./, /^203\.0\.113\./, /^0\.0\.0\.0$/, /^255\./];
  for (const address of text.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) ?? []) {
    expect(documentation.some((range) => range.test(address)), address).toBe(true);
  }
  for (const name of text.match(/\b[a-z0-9.-]+\.(?:com|net|org)\b/gi) ?? []) {
    expect(/(^|\.)example\.(com|net|org)$/i.test(name), name).toBe(true);
  }
});

it('adds the services and logs lesson', () => {
  expectTypedLesson('linux.services-logs', {
    moduleId: 'linux.system', position: 0, difficulty: 'foundation', prerequisiteIds: [],
    competencyIds: ['linux.inspect-service', 'linux.control-service', 'linux.read-service-logs'],
    commandIds: ['linux.systemctl', 'linux.journalctl'],
  });
  expectAccepted({
    'linux.recall-journal-since': ['journalctl -u nginx --since "10 min ago"', 'journalctl --unit nginx --since "10 min ago"'],
    'linux.recall-journal-follow': ['journalctl -u nginx -f', 'journalctl -fu nginx'],
    'linux.practice-systemctl-status': ['systemctl status nginx', 'systemctl status nginx.service'],
  });
});

it('adds the files and search lesson', () => {
  expectTypedLesson('linux.files-search', {
    moduleId: 'linux.system', position: 1, difficulty: 'foundation', prerequisiteIds: [],
    competencyIds: ['linux.find-files', 'linux.search-text', 'linux.follow-file'],
    commandIds: ['linux.find', 'linux.grep', 'linux.tail'],
  });
  expectAccepted({
    'linux.recall-grep-recursive': ['grep -rn timeout /etc/nginx', 'grep -nr timeout /etc/nginx', 'grep -r -n timeout /etc/nginx'],
    'linux.recall-tail-lines': ['tail -n 50 /var/log/syslog', 'tail -50 /var/log/syslog', 'tail --lines=50 /var/log/syslog'],
    'linux.practice-grep-ignore-case': ['grep -i error app.log', 'grep --ignore-case error app.log'],
  });
});

it('adds the disk and memory lesson', () => {
  const { exercises } = expectTypedLesson('linux.disk-memory', {
    moduleId: 'linux.system', position: 2, difficulty: 'foundation', prerequisiteIds: [],
    competencyIds: ['linux.check-filesystem-space', 'linux.find-large-directories', 'linux.read-memory'],
    commandIds: ['linux.df', 'linux.du', 'linux.free'],
  });
  expectAccepted({
    'linux.practice-df-human': ['df -h', 'df --human-readable'],
    'linux.recall-du-summary': ['du -sh /var/*', 'du -hs /var/*', 'du -s -h /var/*'],
    'linux.recall-free-human': ['free -h', 'free --human'],
  });
  const memory = exercises.find(({ type }) => type === 'output-interpretation');
  if (memory?.type !== 'output-interpretation' || !('options' in memory.answer)) throw new Error('Missing memory choice.');
  const answer = memory.answer;
  const correct = answer.options.find(({ id }) => id === answer.correctOptionId);
  expect(correct?.text).toMatch(/available/);
});

it('adds the DNS resolution lesson with a when-to-use concept per tool', () => {
  const { pack } = expectTypedLesson('linux.dns-resolution', {
    moduleId: 'linux.networking', position: 2, difficulty: 'foundation', prerequisiteIds: [],
    competencyIds: ['linux.query-dns-record', 'linux.query-specific-resolver', 'linux.inspect-system-resolver'],
    commandIds: ['linux.dig', 'linux.nslookup', 'linux.resolvectl'],
  });
  expect(pack.modules.find(({ id }) => id === 'linux.networking')?.lessonIds.slice(0, 3))
    .toEqual(['linux.socket-inspection', 'linux.addresses-routes', 'linux.dns-resolution']);
  for (const id of ['linux.when-dig', 'linux.when-nslookup', 'linux.when-resolvectl']) {
    expect(pack.concepts.find((concept) => concept.id === id)?.explanation).toBeTruthy();
  }
  expectAccepted({
    'linux.recall-dig-short': ['dig +short example.com', 'dig example.com +short'],
    'linux.recall-dig-server': ['dig @192.0.2.53 example.com', 'dig example.com @192.0.2.53'],
    'linux.recall-dig-mx': ['dig MX example.com', 'dig example.com MX', 'dig -t MX example.com'],
  });
});

it('adds the path and ports lesson', () => {
  const { pack } = expectTypedLesson('linux.path-ports', {
    moduleId: 'linux.networking', position: 3, difficulty: 'foundation', prerequisiteIds: [],
    competencyIds: ['linux.test-reachability', 'linux.trace-path', 'linux.test-tcp-port', 'linux.test-http'],
    commandIds: ['linux.ping', 'linux.traceroute', 'linux.tracepath', 'linux.nc', 'linux.curl'],
  });
  for (const id of ['linux.when-ping', 'linux.when-traceroute', 'linux.when-tracepath', 'linux.when-nc', 'linux.when-curl']) {
    expect(pack.concepts.find((concept) => concept.id === id)?.explanation).toBeTruthy();
  }
  expect(pack.concepts.find(({ id }) => id === 'linux.when-traceroute')?.explanation).toContain('tracert');
  expect(pack.commands.find(({ id }) => id === 'linux.nc')?.pitfalls.join(' ')).toContain('OpenBSD');
  expectAccepted({
    'linux.recall-nc-port': ['nc -zv 192.0.2.10 443', 'nc -vz 192.0.2.10 443', 'nc -z -v 192.0.2.10 443'],
    'linux.recall-ping-count': ['ping -c 4 192.0.2.10', 'ping -c4 192.0.2.10'],
    'linux.recall-curl-head': ['curl -I https://example.com', 'curl --head https://example.com'],
    'linux.recall-curl-verbose': ['curl -v https://example.com', 'curl --verbose https://example.com'],
  });
});

it('adds the scenario lesson with one tool per symptom', () => {
  const { exercises } = expectTypedLesson('linux.choose-tool', {
    moduleId: 'linux.networking', position: 4, difficulty: 'intermediate',
    prerequisiteIds: ['linux.socket-inspection', 'linux.addresses-routes', 'linux.dns-resolution', 'linux.path-ports'],
    competencyIds: ['linux.choose-dns-tool', 'linux.choose-path-tool', 'linux.diagnose-layered'],
    commandIds: [],
  });
  const tools = new Set<string>();
  for (const item of exercises) {
    if (!typedTypes.has(item.type) || !('answer' in item) || !('canonical' in item.answer)) continue;
    const name = item.answer.canonical.split(' ')[0];
    tools.add(name);
    expect(item.prompt, item.id).not.toMatch(new RegExp(`\\b${name}\\b`));
    for (const form of item.answer.alternatives) expect(form.startsWith(`${name} `), form).toBe(true);
  }
  for (const tool of ['dig', 'resolvectl', 'ping', 'nc', 'curl', 'ss']) expect(tools.has(tool), tool).toBe(true);
  expect(tools.has('tracepath') || tools.has('traceroute')).toBe(true);
  const scenarios = exercises.filter(({ type }) => type === 'troubleshooting');
  expect(scenarios).toHaveLength(1);
  const [scenario] = scenarios;
  if (scenario.type !== 'troubleshooting') throw new Error('Missing layered scenario.');
  expect(scenario.steps.map(({ observation }) => observation.match(/^Simulated output from (\S+)/)?.[1]))
    .toEqual(['ip', 'ping', 'dig', 'nc', 'curl']);
  expect(scenario.steps.at(-1)?.onCorrect).toMatchObject({ type: 'complete', success: true });
});

it('accepts the equivalent forms found in the final review', () => {
  expectAccepted({
    'linux.recall-grep-recursive': ['grep -rn "timeout" /etc/nginx', "grep -nr 'timeout' /etc/nginx", 'grep -rn timeout /etc/nginx/'],
    'linux.recall-journal-follow': ['journalctl -u nginx.service -f', 'journalctl --follow -u nginx', 'journalctl -f --unit=nginx'],
    'linux.recall-journal-since': ['journalctl -u nginx.service --since "10 min ago"', "journalctl --since '10 min ago' -u nginx", 'journalctl -S "10 min ago" -u nginx'],
    'linux.choose-ss': ["ss -ltnp 'sport = :8080'", 'ss -tlnp "sport = :8080"', 'ss -ltn -p'],
    'linux.correct-du-depth': ['du -hd1 /var', 'du -h --max-depth 1 /var', 'du --human-readable --max-depth=1 /var'],
    'linux.recall-systemctl-failed': ['--state failed'],
    'linux.recall-traceroute-tcp': ['-M tcp', '--module=tcp'],
    'linux.recall-dig-mx': ['dig -t mx example.com', 'dig -tMX example.com'],
    'linux.recall-dig-server': ['dig A @192.0.2.53 example.com', 'dig example.com @192.0.2.53 A'],
    'linux.choose-dig-server': ['dig A @192.0.2.53 api.example.com'],
    'linux.recall-du-summary': ['du --summarize -h /var/*'],
    'linux.correct-find-order': ['find /var/log -name "*.log" -type f'],
    'linux.recall-curl-head': ['curl -I https://example.com/'],
    'linux.recall-curl-verbose': ['curl -v https://example.com/'],
    'linux.choose-curl': ['curl -I https://example.com/'],
    'linux.recall-nslookup-server': ['nslookup example.com 192.0.2.53'],
  });
});

it('states the review corrections as fact', () => {
  const { commands, concepts, exercises } = readPilot();
  const traceroute = commands.find(({ id }) => id === 'linux.traceroute')!;
  expect(traceroute.flags.find(({ id }) => id === 'icmp')?.constraints.join(' ')).not.toContain('Requires root');
  expect(traceroute.pitfalls.join(' ')).not.toContain('-T and -I require root');
  expect(concepts.find(({ id }) => id === 'linux.when-traceroute')?.explanation).not.toContain('-T and -I require root');
  expect(concepts.find(({ id }) => id === 'linux.when-nc')?.explanation).toContain('REJECT');
  const prompt = (id: string) => exercises.find((item) => item.id === id)?.prompt ?? '';
  expect(prompt('linux.choose-ping')).not.toMatch(/ICMP|echo/i);
  expect(prompt('linux.choose-nc')).not.toMatch(/echo/i);
  expect(exercises.find(({ id }) => id === 'linux.recall-resolvectl-query')?.prompt).not.toContain('exactly as applications');
  const free = commands.find(({ id }) => id === 'linux.free')!;
  for (const { output } of free.examples) {
    if (output.type !== 'simulated') continue;
    const mem = output.text.split('\n').find((line) => line.startsWith('Mem:'))!.split(/\s+/).slice(1);
    const value = (text: string) => parseFloat(text) * (text.endsWith('Gi') ? 1024 : text.endsWith('Mi') ? 1 : 1);
    expect(Math.abs(value(mem[0]) - value(mem[5]) - value(mem[1])) / value(mem[0])).toBeLessThan(0.02);
  }
});

it('embeds a valid linked example and the generated input schema in the authoring prompt', () => {
  const prompt = buildLearningAuthoringPrompt();
  expect(prompt).toContain(JSON.stringify(learningPackJsonSchema(), null, 2));
  const match = prompt.match(/<example>\n([\s\S]*?)\n<\/example>/);
  expect(match).not.toBeNull();
  const result = parseLearningPack(JSON.parse(match![1]));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  expect(validateReferences(result.pack, new Map())).toEqual([]);
  expect(auditLearningPack(result.pack)).toEqual([]);
});

it('seeds the pilot twice without changing records, links or learner history', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'netdrill-pilot-'));
  const db = getDbClient(`file:${join(directory, 'catalog.db')}`);
  try {
    const pilot = readPilot();
    const entities = collectEntities(pilot).length;
    const lesson = pilot.lessons[0].id;
    const exercise = pilot.exercises[0].id;
    expect(await seedLearningContent(db, pilotDirectory)).toEqual({ packs: 1, entities });
    await db.batch([
      { sql: "INSERT INTO learning_attempts (attempt_id, exercise_id, mode, state, created_at, updated_at) VALUES ('attempt', ?, 'recall', '{}', 'then', 'then')", args: [exercise] },
      { sql: "INSERT INTO learning_review_events VALUES ('review', 'attempt', ?, '{}', 'then')", args: [exercise] },
      { sql: "INSERT INTO learning_review_state (exercise_id, due_at, updated_at) VALUES (?, 'tomorrow', 'then')", args: [exercise] },
      { sql: "INSERT INTO learning_lesson_progress VALUES (?, 'started', 'then')", args: [lesson] },
      "UPDATE learning_entities SET updated_at = 'baseline'",
    ], 'write');
    const queries = [
      'SELECT * FROM learning_entities ORDER BY id',
      'SELECT * FROM learning_links ORDER BY from_id, to_id, relation',
      'SELECT * FROM learning_attempts',
      'SELECT * FROM learning_review_events',
      'SELECT * FROM learning_review_state',
      'SELECT * FROM learning_lesson_progress',
    ];
    const before = await db.batch(queries, 'read');
    expect(await seedLearningContent(db, pilotDirectory)).toEqual({ packs: 1, entities });
    const after = await db.batch(queries, 'read');
    expect(after.map(({ rows }) => rows)).toEqual(before.map(({ rows }) => rows));

    writeFileSync(join(directory, 'broken.json'), '{');
    await expect(seedLearningContent(db, directory)).rejects.toThrow('broken.json: Invalid JSON.');
    writeFileSync(join(directory, 'broken.json'), '{}');
    await expect(seedLearningContent(db, directory)).rejects.toThrow('broken.json');
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});


it('reports invalid database configuration without printing connection details', () => {
  const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-learning.ts'], {
    encoding: 'utf8',
    env: { ...process.env, TURSO_DATABASE_URL: 'https://[invalid-test-connection-value' },
  });
  expect(child.status).toBe(1);
  expect(child.stderr.trim()).toBe('Learning seed failed. Check the content and database configuration.');
});
