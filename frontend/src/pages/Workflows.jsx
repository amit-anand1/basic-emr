import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { useAccess, useRoles } from '../access.js';
import { ErrorBox, PageHeader } from '../components/ui.jsx';

const KEY = 'appointmentTypeApproval';

/** Approval workflow for custom appointment types: two levels, each a role. */
export default function Workflows() {
  const { env } = useOutletContext();
  const roles = useRoles(env._id);
  const { canEdit } = useAccess(env._id);
  const editable = canEdit('exceptions');
  const [wf, setWf] = useState(null);
  const [l1, setL1] = useState('');
  const [l2, setL2] = useState('');
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState('');

  const load = useCallback(() => {
    api(`/environments/${env._id}/workflows`).then((list) => {
      const w = list.find((x) => x.key === KEY) || null;
      setWf(w);
      setL1(w?.levels?.[0]?.role || '');
      setL2(w?.levels?.[1]?.role || '');
    }).catch(setError);
  }, [env._id]);
  useEffect(load, [load]);

  async function save() {
    setSaved('');
    try {
      await api(`/environments/${env._id}/workflows/${KEY}`, { method: 'PUT', body: { levels: [l1, l2] } });
      setError(null);
      setSaved('Saved. It applies to appointment types created from now on; requests already waiting keep their old route.');
      load();
    } catch (e) {
      setError(e);
    }
  }
  async function clear() {
    try {
      await api(`/environments/${env._id}/workflows/${KEY}`, { method: 'DELETE' });
      setError(null);
      setSaved('Cleared. Custom appointment types are approved in one step again.');
      load();
    } catch (e) {
      setError(e);
    }
  }
  const options = (roles || []).map((r) => <option key={r.name} value={r.name}>{r.name}</option>);
  return (
    <div>
      <PageHeader title="Workflows" subtitle="Who approves what. For now: one workflow, for custom appointment types." >
        {!editable && <span className="badge gray">View only for this role</span>}
      </PageHeader>
      <ErrorBox error={error} />
      {saved && <div className="alert">{saved}</div>}
      <section className="card">
        <h3>Custom appointment type approval</h3>
        <p className="muted">A new appointment type whose duration differs from the standard goes to level 1; when level 1 approves, it goes to level 2. Only someone acting as that level's role can approve or reject. Rejecting at any level ends it.</p>
        <div className="wf-levels">
          <label>Level 1</label>
          <select value={l1} disabled={!editable} onChange={(e) => setL1(e.target.value)}><option value="">— choose a role —</option>{options}</select>
          <label>Level 2</label>
          <select value={l2} disabled={!editable} onChange={(e) => setL2(e.target.value)}><option value="">— choose a role —</option>{options}</select>
        </div>
        <p className="muted small">{wf ? `Last saved by ${wf.updatedBy || 'unknown'}.` : 'No workflow set: a custom appointment type is approved in a single step by whoever has access to Exceptions.'}</p>
        {editable && (
          <div className="form-actions">
            {wf && <button className="btn danger" onClick={clear}>Clear workflow</button>}
            <button className="btn primary" disabled={!l1 || !l2} onClick={save}>Save workflow</button>
          </div>
        )}
      </section>
    </div>
  );
}
