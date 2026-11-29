'use client';

import React from 'react';

import { useEffect, useRef, useState } from 'react';
import type { LessonStatus } from '@/lib/learning/lesson-progress';

/** Reports an opened lesson and lets the learner save completion. */
export function LessonProgress({ id, initial }: { id: string; initial: LessonStatus | null }) {
  const [status, setStatus] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const locked = useRef(false);
  useEffect(() => {
    if (initial) return;
    void fetch('/api/learning/lesson-progress', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessonId: id, status: 'opened' }) }).catch(() => {});
  }, [id, initial]);
  return <section aria-label="Lesson progress">
    {status === 'completed' ? <p role="status">Lesson completed.</p> : <button type="button" disabled={pending} onClick={async () => {
      if (locked.current) return;
      locked.current = true;
      setPending(true);
      setError(false);
      try {
        const response = await fetch('/api/learning/lesson-progress', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lessonId: id, status: 'completed' }) });
        if (!response.ok) throw new Error('Save failed');
        setStatus('completed');
      } catch {
        setError(true);
      } finally {
        locked.current = false;
        setPending(false);
      }
    }}>{pending ? 'Saving progress' : 'Mark complete'}</button>}
    {error && <p role="alert">Progress could not be saved. Try again.</p>}
  </section>;
}
