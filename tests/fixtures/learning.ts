/**
 * Returns a fresh, linked learning pack for socket inspection tests.
 *
 * @returns Authored input before parsing and defaults are applied.
 */
export function learningPackFixture() {
  return {
    format: 'netdrill.pack/v2',
    topic: { slug: 'linux', title: 'Linux' },
    modules: [{
      id: 'linux.networking', title: 'Networking', description: 'Inspect local network endpoints.',
      position: 0, lessonIds: ['linux.socket-inspection'],
    }],
    lessons: [{
      id: 'linux.socket-inspection', title: 'Socket Inspection', moduleId: 'linux.networking',
      position: 0, objectives: ['Identify TCP listeners.'], difficulty: 'foundation',
      competencyIds: ['linux.identify-listeners'], conceptIds: ['linux.socket'],
      commandIds: ['linux.ss'], exerciseIds: ['linux.recall-listeners'],
      sections: [
        { type: 'text', text: 'Start by inspecting listeners on the local host.' },
        { type: 'concept', conceptId: 'linux.socket' },
        { type: 'worked-example', commandId: 'linux.ss', exampleId: 'tcp-listeners' },
        { type: 'procedure', procedureId: 'linux.inspect-local-listeners' },
        { type: 'practice', exerciseId: 'linux.recall-listeners' },
      ],
    }],
    competencies: [{
      id: 'linux.identify-listeners', title: 'Identify listeners',
      outcome: 'Identify the local bind address of a TCP listener.',
    }],
    concepts: [{
      id: 'linux.socket', title: 'Socket', explanation: 'A socket represents a communication endpoint.',
      example: 'A server listens for TCP connections on a socket.',
      misconceptions: ['Not all sockets accept new connections.'], sourceIds: ['linux.ss-manual'],
    }],
    commands: [{
      id: 'linux.ss', name: 'ss', summary: 'Inspect sockets.', synopsis: 'ss [options] [filter]',
      defaultBehavior: 'Displays open non-listening sockets.',
      description: 'Use socket inspection to identify locally bound endpoints.',
      platform: 'Linux', version: 'iproute2 6.x',
      flags: [{
        id: 'listening', forms: ['-l', '--listening'], purpose: 'Show listening sockets.',
        defaultBehavior: 'Listening sockets are omitted.', whenToUse: 'When verifying a service bind.',
        examples: ['ss -l'],
      }],
      arguments: [{
        id: 'filter', syntax: 'FILTER', format: 'Socket filter expression',
        acceptedValues: ['A socket filter expression.'], required: false, examples: ['sport = :8080'],
      }],
      examples: [{
        id: 'tcp-listeners', title: 'List TCP listeners', scenario: 'Inspect local TCP listening endpoints.',
        command: 'ss -lt', tokens: [{ type: 'flag', id: 'listening', token: 'l', explanation: 'Select listeners.' }],
        output: { type: 'simulated', text: 'LISTEN 0 128 127.0.0.1:8080 0.0.0.0:*' },
        interpretation: 'The service listens on local port 8080 over loopback.',
        difficulty: 'foundation',
      }],
      pitfalls: ['A loopback bind does not accept direct connections from remote hosts.'],
      conceptIds: ['linux.socket'], sourceIds: ['linux.ss-manual'],
    }],
    procedures: [{
      id: 'linux.inspect-local-listeners', title: 'Inspect local listeners',
      scenario: 'A service is expected to listen locally on port 8080.',
      goal: 'Confirm the bind address.', preconditions: ['Run the inspection on the host running the service.'],
      steps: [{
        command: 'ss -lt', purpose: 'List listening TCP sockets.',
        interpretation: 'Read the local address column for the service port.',
      }],
      expectedOutcomes: ['Identify the configured local bind address.'], sourceIds: ['linux.ss-manual'],
    }],
    exercises: [{
      id: 'linux.recall-listeners', type: 'command-recall', prompt: 'List TCP listening sockets.',
      competencyIds: ['linux.identify-listeners'], difficulty: 'foundation',
      answer: { canonical: ' ss -lt\n', alternatives: ['ss -l -t  '], normalization: 'exact' },
      hints: ['Select only listeners.'], explanation: 'The options select listening sockets and TCP.',
      learningIds: ['linux.socket-inspection'],
    }],
    sources: [{
      id: 'linux.ss-manual', title: 'ss manual', url: 'https://man7.org/linux/man-pages/man8/ss.8.html',
      version: 'iproute2 6.x', platform: 'Linux', verifiedOn: '2026-11-28',
    }],
  };
}
