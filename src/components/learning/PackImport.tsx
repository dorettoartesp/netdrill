'use client';

import React, { useState, type FormEvent } from 'react';
import type { LearningImportResult } from '@/lib/learning/import';

/** Permits confirmation only for the exact payload validated by the server. */
export function canConfirmImport(previewed: string | null, payload: string, busy: boolean): boolean {
  return !busy && previewed !== null && previewed === payload;
}

/** Requires fresh validation after a client rejection other than timeout or rate limiting. */
export function requiresNewImportPreview(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** Previews, confirms, and exports v2 learning packs. */
export function PackImport({ prompt, schema }: { prompt: string; schema: string }) {
  const [payload, setPayload] = useState('');
  const [previewed, setPreviewed] = useState<string | null>(null);
  const [result, setResult] = useState<LearningImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [copied, setCopied] = useState(false);

  /** Replaces the editor text and invalidates any existing preview. */
  function edit(text: string) {
    setPayload(text);
    setPreviewed(null);
    setResult(null);
    setFileError('');
  }

  /** Sends the current text to the real authoring endpoint. */
  async function submit(dryRun: boolean) {
    if (busy || !payload.trim() || (!dryRun && !canConfirmImport(previewed, payload, busy))) return;
    setBusy(true);
    if (dryRun) setPreviewed(null);
    try {
      const response = await fetch('/api/learning/import' + (dryRun ? '?dryRun=true' : ''), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload,
      });
      if (requiresNewImportPreview(response.status)) setPreviewed(null);
      const outcome: LearningImportResult = await response.json();
      setResult(outcome);
      if (response.ok && outcome.ok) setPreviewed(dryRun ? payload : null);
    } catch {
      setResult({ ok: false, issues: [{ path: '', code: 'request-failed', message: 'The request failed. Try again.' }] });
    } finally {
      setBusy(false);
    }
  }

  /** Downloads the selected topic without leaving the authoring workspace. */
  async function downloadPack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (exporting) return;
    const topic = String(new FormData(event.currentTarget).get('topic'));
    setExporting(true);
    setExportError('');
    try {
      const response = await fetch('/api/learning/import?' + new URLSearchParams({ topic }));
      if (!response.ok) {
        const failure: Extract<LearningImportResult, { ok: false }> = await response.json();
        setExportError(failure.issues[0]?.message ?? 'The export could not be completed. Try again.');
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `netdrill-${topic}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch {
      setExportError('The export could not be completed. Try again.');
    } finally {
      setExporting(false);
    }
  }

  return <div className="learning-import">
    <h1>Import content</h1>
    <p>Validate a NetDrill v2 pack before saving it to the learning catalog.</p>
    <div className="learning-workspace-grid"><section className="learning-workspace-panel"><h2>Learning pack</h2>
      <label>Upload JSON <input type="file" accept=".json,application/json" disabled={busy} onChange={async event => {
        const file = event.currentTarget.files?.[0];
        if (!file) return;
        setPreviewed(null);
        setResult(null);
        setFileError('');
        setBusy(true);
        try {
          if (file.size > 2 * 1024 * 1024) throw new Error();
          edit(await file.text());
        } catch { setFileError('The file could not be read or exceeds the 2 MiB limit.'); }
        finally { setBusy(false); }
      }} /></label>
      {fileError && <p role="alert">{fileError}</p>}
      <label htmlFor="learning-pack-json">Pack JSON</label>
      <textarea id="learning-pack-json" value={payload} onChange={event => edit(event.target.value)} rows={12} disabled={busy} style={{ width: '100%' }} />
      <button type="button" disabled={busy || !payload.trim()} onClick={() => void submit(true)}>Preview import</button>{' '}
      <button type="button" disabled={!canConfirmImport(previewed, payload, busy)} onClick={() => void submit(false)}>Confirm import</button>
      {busy && <p role="status">Processing the pack…</p>}
      {result?.ok && <section role="status"><h3>{result.dryRun ? 'Import preview' : 'Import complete'}</h3>
        <p>Created: {result.summary.created} · Updated: {result.summary.updated} · Unchanged: {result.summary.unchanged}</p>
        {result.warnings.length > 0 && <><h4>Warnings</h4><ul>{result.warnings.map((issue, index) => <li key={index}>{issue.path} {issue.message}</li>)}</ul></>}
      </section>}
      {result && !result.ok && <section role="alert"><h3>Import unsuccessful</h3><ul>
        {result.issues.map((issue, index) => <li key={index}>{issue.path} {issue.message}</li>)}
      </ul></section>}
    </section>
    <aside className="learning-workspace-panel"><section><h2>Pack tools</h2>
      <a download="learning-pack.schema.json" href={'data:application/json;charset=utf-8,' + encodeURIComponent(schema)}>Download JSON schema</a>
      <details><summary>Authoring prompt</summary><textarea aria-label="Authoring prompt" readOnly value={prompt} rows={8} style={{ width: '100%' }} />
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(prompt); setCopied(true); }
          catch { setCopied(false); }
        }}>{copied ? 'Prompt copied' : 'Copy prompt'}</button>
      </details>
    </section>
    <section><h2>Export content</h2>
      <form onSubmit={downloadPack}>
        <label>Topic slug <input name="topic" required pattern="[a-z0-9][a-z0-9\-]{0,39}" disabled={exporting} /></label>
        <button type="submit" disabled={exporting}>{exporting ? 'Exporting…' : 'Export pack'}</button>
      </form>
      {exportError && <p role="alert">{exportError}</p>}
    </section>
    </aside></div>
  </div>;
}
