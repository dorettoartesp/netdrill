import React from 'react';
import type { Command } from '@/lib/learning/content';

/** Presents the documented behavior and worked examples of a command. */
export function CommandAnatomy({ command, exampleId, mode = 'full' }: { command: Command; exampleId?: string; mode?: 'full' | 'anatomy' | 'example' }) {
  const examples = exampleId ? command.examples.filter((example) => example.id === exampleId) : command.examples;
  return <article>
    {mode !== 'example' && <><h3><code>{command.name}</code></h3>
    <p>{command.summary}</p><p>{command.description}</p><p>{command.platform} · {command.version}</p>
    <h4>Syntax</h4><pre>{command.synopsis}</pre>
    <p><strong>Default behavior:</strong> {command.defaultBehavior}</p>
    {command.flags.length > 0 && <><h4>Options</h4><dl>{command.flags.map((flag) => <React.Fragment key={flag.id}>
      <dt><code>{flag.forms.join(', ')}</code></dt><dd>
        <p>{flag.purpose}</p><p>{flag.whenToUse}</p><p><strong>Default:</strong> {flag.defaultBehavior}</p>
        {flag.examples.map((example) => <pre key={example}>{example}</pre>)}
      </dd>
    </React.Fragment>)}</dl></>}
    {command.arguments.length > 0 && <><h4>Arguments</h4><dl>{command.arguments.map((arg) => <React.Fragment key={arg.id}>
      <dt><code>{arg.syntax}</code></dt><dd><p>{arg.format}</p>{arg.units && <p>Units: {arg.units}</p>}
        <p>{arg.required ? 'Required' : 'Optional'}</p>{arg.acceptedValues.length > 0 && <p>Accepted values: {arg.acceptedValues.join(', ')}</p>}
        {arg.examples.map((example) => <pre key={example}>{example}</pre>)}</dd>
    </React.Fragment>)}</dl></>}
    </>}
    {mode !== 'anatomy' && examples.map((example) => <section key={example.id} id={example.id}>
      <h4>{example.title}</h4><p>{example.scenario}</p><pre>{example.command}</pre>
      {example.tokens.length > 0 && <dl>{example.tokens.map((token, index) => <React.Fragment key={index}><dt><code>{token.token}</code></dt><dd>{token.explanation}</dd></React.Fragment>)}</dl>}
      {example.output.type === 'simulated' ? <><h5>Simulated output</h5><pre>{example.output.text}</pre></> : <p>No output.</p>}
      <p>{example.interpretation}</p>{example.risks.map((risk) => <p key={risk}>{risk}</p>)}
    </section>)}
  </article>;
}
