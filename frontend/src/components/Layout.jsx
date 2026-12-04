import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch, useParams } from 'react-router-dom';
import { api, getActor, setActor, setActing, useActing } from '../api.js';
import { AREA_OF_PAGE, useAccess, useRoles } from '../access.js';
import { StatusBadge } from './ui.jsx';

/**
 * Role and user pickers (no login). Default role: Admin. Picking a user acts as that
 * user (their name and their role); the role can still be changed afterwards.
 */
function ActingBar({ envId, onName }) {
  const roles = useRoles(envId);
  const { role, user } = useActing();
  const [users, setUsers] = useState([]);
  useEffect(() => {
    api(`/environments/${envId}/users`).then(setUsers).catch(() => setUsers([]));
  }, [envId, role]);
  useEffect(() => {
    if (roles && !roles.some((r) => r.name === role)) setActing({ role: 'Admin', user: '' });
  }, [roles, role]);
  function pickUser(username) {
    if (!username) return setActing({ user: '' });
    const u = users.find((x) => x.username === username);
    setActing({ user: username, role: roles?.some((r) => r.name === u?.role) ? u.role : role });
    onName(username);
  }
  return (
    <>
      <label className="actor">
        User
        <select value={user} onChange={(e) => pickUser(e.target.value)}>
          <option value="">— none —</option>
          {users.map((u) => <option key={u.username} value={u.username}>{u.fullName ? `${u.fullName} (${u.username})` : u.username}</option>)}
        </select>
      </label>
      <label className="actor">
        Role
        <select value={role} onChange={(e) => setActing({ role: e.target.value })}>
          {(roles || [{ name: 'Admin' }]).map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
        </select>
      </label>
    </>
  );
}

/** App frame: top bar + page area. */
export function Shell() {
  const [actor, setActorState] = useState(getActor());
  const inEnv = useMatch('/env/:envId/*');
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">+</span> Basic EMR
        </Link>
        <div className="acting">
        <label className="actor">
          Acting as
          <input
            value={actor}
            placeholder="your name"
            onChange={(e) => {
              setActorState(e.target.value);
              setActor(e.target.value);
            }}
          />
        </label>
        {inEnv && (
          <ActingBar
            envId={inEnv.params.envId}
            onName={(n) => { setActorState(n); setActor(n); }}
          />
        )}
        </div>
      </header>
      <Outlet />
    </div>
  );
}

const NAV = [
  ['', 'Overview'],
  ['config', 'Configuration'],
  ['roles', 'Roles'],
  ['workflows', 'Workflows'],
  ['exceptions', 'Exceptions'],
  ['import', 'Data Imports'],
  ['patients', 'Patients'],
  ['schedule', 'Schedule'],
  ['integrations', 'Interfaces'],
  ['audit', 'Audit Log'],
];

/** Everything inside one environment: sidebar + page. Pages get { env, reloadEnv } via useOutletContext(). */
export function EnvShell() {
  const { envId } = useParams();
  const [env, setEnv] = useState(null);
  const [error, setError] = useState('');
  const access = useAccess(envId);
  const page = useLocation().pathname.split('/')[3] || '';

  const reloadEnv = useCallback(() => {
    api(`/environments/${envId}`).then(setEnv).catch((e) => setError(e.message));
  }, [envId]);
  useEffect(reloadEnv, [reloadEnv]);

  if (error) return <div className="page"><div className="alert error">{error}</div><Link to="/">← Back to environments</Link></div>;
  if (!env) return <div className="page muted">Loading…</div>;

  return (
    <div className="env-layout">
      <aside className="sidebar">
        <Link to="/" className="back">← All environments</Link>
        <div className="env-card">
          <div className="env-name">{env.name}</div>
          <StatusBadge value={env.status} />
        </div>
        <nav>
          {NAV.filter(([path]) => access.canSee(AREA_OF_PAGE[path])).map(([path, label]) => (
            <NavLink key={label} to={`/env/${envId}${path ? `/${path}` : ''}`} end={!path}>
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="page">
        {access.canSee(AREA_OF_PAGE[page])
          ? <Outlet context={{ env, reloadEnv }} />
          : <div className="alert error"><strong>{access.role} has no access to this page.</strong> Pick another role in the top bar.</div>}
      </main>
    </div>
  );
}
