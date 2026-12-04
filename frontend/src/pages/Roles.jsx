import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { refreshRoles, useAccess, useRoles } from '../access.js';
import { ErrorBox, Modal, PageHeader } from '../components/ui.jsx';

const LEVEL_LABEL = { none: 'No access', view: 'View only', edit: 'Can edit' };

function Perms({ permissions, areas }) {
  return (
    <div>
      {areas.map((a) => {
        const lv = permissions?.[a.key] || 'none';
        return <span key={a.key} className={`perm ${lv}`}>{a.label}: {lv === 'edit' ? 'edit' : lv}</span>;
      })}
    </div>
  );
}

/** Roles of this environment: the defaults (locked) and any custom roles. */
export default function Roles() {
  const { env } = useOutletContext();
  const roles = useRoles(env._id);
  const { canEdit } = useAccess(env._id);
  const editable = canEdit('configuration');
  const [areas, setAreas] = useState([]);
  const [editing, setEditing] = useState(null); // null | 'new' | role
  const [error, setError] = useState(null);
  useEffect(() => { api('/roles').then((m) => setAreas(m.areas)).catch(setError); }, []);

  async function remove(r) {
    if (!window.confirm(`Delete role "${r.name}"?`)) return;
    try {
      await api(`/environments/${env._id}/roles/${encodeURIComponent(r.name)}`, { method: 'DELETE' });
      setError(null);
      refreshRoles(env._id);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div>
      <PageHeader title="Roles" subtitle="What each role can do. Default roles exist in every environment and are locked. Add a custom role when the practice needs one.">
        {editable ? <button className="btn primary" onClick={() => setEditing('new')}>+ Add role</button> : <span className="badge gray">View only for this role</span>}
      </PageHeader>
      <ErrorBox error={error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Role</th><th>Type</th><th>Access</th><th>Users</th>{editable && <th />}</tr></thead>
          <tbody>
            {!roles && <tr><td colSpan={5} className="empty">Loading…</td></tr>}
            {(roles || []).map((r) => (
              <tr key={r.name}>
                <td><strong>{r.name}</strong><div className="muted small">{r.description}</div></td>
                <td><span className={`badge ${r.isDefault ? 'gray' : 'blue'}`}>{r.isDefault ? 'Default (locked)' : 'Custom'}</span></td>
                <td><Perms permissions={r.permissions} areas={areas} /></td>
                <td>{r.userCount}</td>
                {editable && (
                  <td className="row-actions">
                    {!r.isDefault && <button className="btn small" onClick={() => setEditing(r)}>Edit</button>}
                    {!r.isDefault && <button className="btn small danger" onClick={() => remove(r)}>Delete</button>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <RoleForm
          envId={env._id}
          areas={areas}
          role={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refreshRoles(env._id); }}
        />
      )}
    </div>
  );
}

function RoleForm({ envId, areas, role, onClose, onSaved }) {
  const [name, setName] = useState(role?.name || '');
  const [description, setDescription] = useState(role?.description || '');
  const [perms, setPerms] = useState(() => Object.fromEntries(areas.map((a) => [a.key, role?.permissions?.[a.key] || 'none'])));
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault();
    try {
      if (role) await api(`/environments/${envId}/roles/${encodeURIComponent(role.name)}`, { method: 'PUT', body: { description, permissions: perms } });
      else await api(`/environments/${envId}/roles`, { method: 'POST', body: { name, description, permissions: perms } });
      onSaved();
    } catch (err) {
      setError(err);
    }
  }
  return (
    <Modal title={role ? `Edit role ${role.name}` : 'Add role'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="field"><label>Role name</label><input value={name} disabled={!!role} onChange={(e) => setName(e.target.value)} required /></div>
        <div className="field"><label>Description</label><input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        <div className="perm-grid">
          {areas.map((a) => (
            <div key={a.key} style={{ display: 'contents' }}>
              <span>{a.label}</span>
              <select value={perms[a.key]} onChange={(e) => setPerms({ ...perms, [a.key]: e.target.value })}>
                {Object.entries(LEVEL_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          ))}
        </div>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary">{role ? 'Save' : 'Create role'}</button>
        </div>
      </form>
    </Modal>
  );
}
