'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { MobileKeyboardBar } from '../MobileKeyboardBar';
import { isExitCommand, shouldSubmitTerminalInput } from '@/lib/validator';
import type { AttemptAction, AttemptSnapshot } from '@/lib/learning/attempts';
import type { StudyMode } from '@/lib/learning/assessment';

interface ExerciseOption {
  id: string;
  label: string;
  mode: StudyMode;
}

type RequestBody =
  | { operation: 'start'; exerciseId: string; mode: StudyMode }
  | { operation: 'action'; attemptId: string; actionId: string; expectedVersion: number; action: AttemptAction };

/** Applies the terminal control command before forwarding verbatim learner text. */
export function practiceInputAction(value: string): AttemptAction | undefined {
  if (value.trim().startsWith(':') && isExitCommand(value)) return { type: 'finish-no-recall' };
  return value.trim() ? { type: 'submit', response: { type: 'text', text: value } } : undefined;
}

/** Displays and updates only committed public attempt data. */
export function PracticeSession({ exercises, selectedId, review, initial }: {
  exercises: ExerciseOption[]; selectedId?: string; review: boolean; initial?: AttemptSnapshot;
}) {
  const [selected, setSelected] = useState(selectedId ?? exercises[0]?.id ?? '');
  const [attempt, setAttempt] = useState(initial);
  const [response, setResponse] = useState('');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ body: RequestBody; message: string }>();
  const [notice, setNotice] = useState('');
  const busy = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const exercise = attempt?.exercise;
  const observation = exercise?.step?.observation ?? exercise?.observation;

  /** Persists an intent and retains its idempotency key if the save needs retrying. */
  async function save(body: RequestBody) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setFailure(undefined);
    setNotice('');
    try {
      const result = await fetch('/api/learning/attempts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!result.ok) {
        const data = await result.json() as { message?: string };
        setFailure({ body, message: data.message ?? 'The attempt could not be saved.' });
        return;
      }
      const next = await result.json() as AttemptSnapshot;
      setAttempt(next);
      if (body.operation === 'start' || next.completed || next.exercise.step?.id !== attempt?.exercise.step?.id) setResponse('');
      const url = new URL(window.location.href);
      url.searchParams.set('attempt', next.id);
      url.searchParams.set('exercise', next.exercise.id);
      window.history.replaceState(null, '', url);
    } catch {
      setFailure({ body, message: 'The attempt could not be saved. Your response is available to retry.' });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  /** Submits an action for the version currently visible to the learner. */
  function act(action: AttemptAction) {
    if (!attempt || attempt.completed) return;
    void save({ operation: 'action', attemptId: attempt.id, actionId: crypto.randomUUID(), expectedVersion: attempt.version, action });
  }

  /** Keeps unsaved text editable and discards a stale retry when it changes. */
  function change(value: string) {
    setResponse(value);
    setFailure(undefined);
    setNotice('');
  }

  /** Validates the current text or authored choice through the common dispatcher. */
  function validate() {
    const action = exercise?.response.type === 'choice' && response
      ? { type: 'submit', response: { type: 'choice', optionId: response } } as const
      : practiceInputAction(response);
    if (action) act(action);
    else setNotice('Enter or select a response before continuing.');
  }

  /** Inserts a mobile symbol at the current selection. */
  function insert(symbol: string) {
    const element = field.current;
    if (!element) return;
    const { selectionStart, selectionEnd } = element;
    change(response.slice(0, selectionStart) + symbol + response.slice(selectionEnd));
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(selectionStart + symbol.length, selectionStart + symbol.length);
    });
  }

  /** Lists authored exercise formats without including assessment answers. */
  const option = exercises.find(({ id }) => id === selected);
  return <div className="nd-learning-grid">
    <section className="nd-practice-panel" aria-labelledby="practice-title">
      <h2 id="practice-title">{exercise ? (exercise.type === 'troubleshooting' ? 'Simulated scenario' : exercise.mode === 'guided' ? 'Guided typing' : exercise.mode === 'review' ? 'Scheduled review' : 'Practice response') : 'Start an attempt'}</h2>
      {exercise && <>
        <p>{exercise.prompt}</p>
        {exercise.step && <p>{exercise.step.prompt}</p>}
        {observation && <div><p>Simulated observation</p><pre>{observation}</pre></div>}
        {exercise.target && <pre>{exercise.target}</pre>}
        {!attempt?.completed && <form onSubmit={(event) => { event.preventDefault(); validate(); }}>
          <fieldset disabled={pending}>
            {attempt?.rubric ? <><h3>Self-assessment rubric</h3><ul>{attempt.rubric.map((item, index) => <li key={index}>{item}</li>)}</ul>
              <button type="button" onClick={() => act({ type: 'self-assess' })}>Finish self-assessment</button></> : <>
              {exercise.response.type === 'choice' ? <fieldset><legend>Choose one response</legend>
                {exercise.response.options.map(({ id, text }) => <label className="nd-practice-option" key={id}>
                  <input type="radio" name="response" value={id} checked={response === id} onChange={() => change(id)} /> {text}
                </label>)}
              </fieldset> : <>
                <label htmlFor="practice-response">Response</label>
                <textarea id="practice-response" ref={field} value={response} onChange={({ target }) => change(target.value)}
                  rows={4} maxLength={16000} autoComplete="off" autoCapitalize="off" spellCheck={false}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing && shouldSubmitTerminalInput(response, true, event.ctrlKey || event.metaKey)) {
                      event.preventDefault();
                      validate();
                    }
                  }} />
                <p>Use Ctrl+Enter to validate. Enter inserts a new line. Submit <code>:done</code> to finish without recall.</p>
                <MobileKeyboardBar docked isBlindTest onInsertChar={insert} onDoneTrigger={() => act({ type: 'finish-no-recall' })} onSubmit={validate} />
              </>}
              <div className="nd-practice-actions">
                <button className="nd-button nd-button-primary" type="submit">Validate</button>
                <button type="button" onClick={() => act({ type: 'hint' })}>Hint</button>
                <button type="button" onClick={() => act({ type: 'reveal' })}>Reveal answer</button>
                <button type="button" onClick={() => act({ type: 'finish-no-recall' })}>Finish without recall</button>
              </div>
            </>}
          </fieldset>
        </form>}
        {attempt?.hint && <p>{attempt.hint}</p>}
        {attempt?.revealed && <pre>{attempt.revealed}</pre>}
        {attempt?.completed && <p><strong>Attempt completed.</strong> <Link href="/learn">Return to learning</Link></p>}
      </>}
      <p role="status">{pending ? 'Saving attempt…' : notice || attempt?.feedback}</p>
      {failure && <div><p role="alert">{failure.message}</p><button type="button" disabled={pending} onClick={() => void save(failure.body)}>Retry save</button></div>}
    </section>
    <aside className="nd-practice-panel">
      <h2>Exercise selection</h2>
      {exercises.length ? <>
        <label htmlFor="practice-exercise">Exercise</label>
        <select id="practice-exercise" value={selected} disabled={pending} onChange={({ target }) => { setSelected(target.value); setFailure(undefined); }}>
          {exercises.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
        <button type="button" disabled={pending || !option} onClick={() => {
          if (option) void save({ operation: 'start', exerciseId: option.id, mode: review ? 'review' : option.mode });
        }}>Start {review ? 'review' : 'practice'}</button>
      </> : <p>No exercises are available.</p>}
    </aside>
  </div>;
}
