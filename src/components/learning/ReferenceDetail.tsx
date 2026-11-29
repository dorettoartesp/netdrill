import React from 'react';
import Link from 'next/link';
import type { Command, LearningPack } from '@/lib/learning/content';
import { CommandAnatomy } from './CommandAnatomy';

/** Displays the public explanation of an authored concept. */
export function ConceptDetail({ concept }: { concept: LearningPack['concepts'][number] }) {
  return <article><h3>{concept.title}</h3><p>{concept.explanation}</p><p>{concept.example}</p>
    {concept.misconceptions.length > 0 && <><h4>Common misconceptions</h4><ul>{concept.misconceptions.map((item) => <li key={item}>{item}</li>)}</ul></>}
  </article>;
}

/** Displays the sequence and simulated results of an authored procedure. */
export function ProcedureDetail({ procedure }: { procedure: LearningPack['procedures'][number] }) {
  return <article><h3>{procedure.title}</h3><p>{procedure.scenario}</p><p>{procedure.goal}</p>
    <ol>{procedure.steps.map((step, index) => <li key={index}><p>{step.purpose}</p><pre>{step.command}</pre>
      {step.output?.type === 'simulated' && <><p>Simulated output</p><pre>{step.output.text}</pre></>}<p>{step.interpretation}</p>
    </li>)}</ol>
    {procedure.preconditions.map((item) => <p key={item}>{item}</p>)}
    {procedure.expectedOutcomes.map((item) => <p key={item}>{item}</p>)}
    {procedure.safetyNotes.map((item) => <p key={item}>{item}</p>)}
    {procedure.recoveryNotes.map((item) => <p key={item}>{item}</p>)}
  </article>;
}

/** Renders a command with its related concepts and documented use cases. */
export function CommandDetail({ command, related = [] }: { command: Command; related?: { id: string; title: string }[] }) {
  return <><CommandAnatomy command={command} />
    {command.useCases.map(({ situation, decision }) => <p key={situation}>{situation} {decision}</p>)}
    {command.pitfalls.map((item) => <p key={item}>{item}</p>)}
    {related.length > 0 && <ul aria-label="Related concepts">{related.map(({ id, title }) =>
      <li key={id}><Link href={`/reference/${id}`}>{title}</Link></li>)}</ul>}
  </>;
}
