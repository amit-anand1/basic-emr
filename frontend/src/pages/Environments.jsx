import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import SpecialtyPicker from '../components/SpecialtyPicker.jsx';
import { ErrorBox, Modal, PageHeader, StatusBadge } from '../components/ui.jsx';

/** Page 1 — list of client environments + "Set up environment". */
export default function Environments() {
  const [envs, setEnvs] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('/environments').then(setEnvs).catch(setError);
  }, []);

  return (
    <div className="page narrow">
      <PageHeader title="Environments" subtitle="One environment per client (clinic or group). Each is configured and migrated separately.">
        <button className="btn primary" onClick={() => setCreating(true)}>+ Set up environment</button>
      </PageHeader>
      <ErrorBox error={error} />
      {envs && envs.length === 0 && (
        <div className="empty-state">
          <h3>No environments yet</h3>
          <p>Create one with <strong>Set up environment</strong>, or run <code>npm run seed:greenfield</code> in the backend folder to load the demo client.</p>
        </div>
      )}
      {envs && envs.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Specialty</th><th>Status</th><th>Target go-live</th><th>Created</th></tr>
            </thead>
            <tbody>
              {envs.map((e) => (
                <tr key={e._id}>
                  <td><Link to={`/env/${e._id}`}><strong>{e.name}</strong></Link></td>
                  <td>{e.organization?.specialty ? <span className="pill specialty">{e.organization.specialty}</span> : <span className="muted">—</span>}</td>
                  <td><StatusBadge value={e.status} /></td>
                  <td>{e.targetGoLive}</td>
                  <td>{new Date(e.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <CreateEnvironment onClose={() => setCreating(false)} />}
    </div>
  );
}

function CreateEnvironment({ onClose }) {
  const navigate = useNavigate();
  const [v, setV] = useState({ name: '', orgName: '', segment: '', specialty: '', targetGoLive: '', description: '' });
  const [error, setError] = useState(null);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    try {
      const env = await api('/environments', {
        method: 'POST',
        body: {
          name: v.name,
          organization: { name: v.orgName || v.name, segment: v.segment, specialty: v.specialty },
          targetGoLive: v.targetGoLive,
          description: v.description,
        },
      });
      navigate(`/env/${env._id}`);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <Modal title="Set up environment" onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <div className="field"><label>Environment name<span className="req">*</span></label><input value={v.name} onChange={set('name')} placeholder="Greenfield Behavioral Health Group" autoFocus /></div>
          <div className="field"><label>Organization legal name</label><input value={v.orgName} onChange={set('orgName')} placeholder="(same as environment name)" /></div>
          <SpecialtyPicker value={v.specialty} onChange={(x) => setV((p) => ({ ...p, specialty: x }))} />
          <div className="field"><label>Segment</label><input value={v.segment} onChange={set('segment')} placeholder="Small group" /></div>
          <div className="field"><label>Target go-live</label><input type="date" value={v.targetGoLive} onChange={set('targetGoLive')} /></div>
          <div className="field span-2"><label>Description</label><textarea rows={2} value={v.description} onChange={set('description')} /></div>
        </div>
        <div className="callout">A new environment starts empty. Specialty is only a label: appointment types, roles and settings are configured afterwards (manually, by import, or by Beacon).</div>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary">Create environment</button>
        </div>
      </form>
    </Modal>
  );
}
