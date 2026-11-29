import React from 'react';
import type { Allocation } from '@/lib/learning/session';

/** Renders the shareable review plan settings as a native GET form. */
export function ReviewSettings({ topics, selected, minutes, allocation }: {
  topics: { id: string; title: string }[]; selected: string[]; minutes: number | null; allocation: Allocation;
}) {
  return <form method="get" className="nd-practice-panel learning-review-settings">
    <h2>Session settings</h2>
    <p><label>Duration <select name="duration" defaultValue={minutes ?? 'untimed'}>
      {[15, 30, 45, 60].map(value => <option key={value} value={value}>{value} minutes</option>)}
      <option value="untimed">Untimed</option>
    </select></label></p>
    <fieldset><legend>Topics</legend>
      {topics.map(({ id, title }) => <label className="learning-action" key={id}>
        <input type="checkbox" name="topic" value={id} defaultChecked={selected.includes(id)} /> {title}
      </label>)}
    </fieldset>
    <fieldset><legend>Allocation (%)</legend>
      {(['review', 'practice', 'learn'] as const).map(key => <p key={key}><label>
        {key[0].toUpperCase() + key.slice(1)} <input type="number" name={key} min={0} max={100} defaultValue={allocation[key]} required />
      </label></p>)}
    </fieldset>
    <button className="learning-action" type="submit">Preview session</button>
  </form>;
}
