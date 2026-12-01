import { Navigate, NavLink, useOutletContext, useParams } from 'react-router-dom';
import EntityManager from '../components/EntityManager.jsx';
import { PageHeader } from '../components/ui.jsx';
import { ENTITY_UI } from '../entities.js';

const GROUPS = [
  ['Practice setup', ['practices', 'locations', 'departments', 'providers', 'appointment-types']],
  ['Billing setup & users', ['billing-contacts', 'payer-enrollments', 'bank-accounts', 'users', 'settings']],
];
const SECTIONS = GROUPS.flatMap(([, s]) => s);

/** Page 3 — configuration (setup data), one tab per type. Order of tabs = recommended order of setup. */
export default function Configuration() {
  const { env } = useOutletContext();
  const { section } = useParams();
  if (!section || !SECTIONS.includes(section)) return <Navigate to={`/env/${env._id}/config/practices`} replace />;
  const ui = ENTITY_UI[section];
  return (
    <div>
      <PageHeader title="Configuration" subtitle="Set up the clinic before migrating data. Work through the two groups in order: practice setup, then billing setup and authorized users." />
      {GROUPS.map(([caption, list]) => (
        <div key={caption} className="tab-group">
          <div className="tab-caption">{caption}</div>
          <div className="tabs">
            {list.map((s) => (
              <NavLink key={s} to={`/env/${env._id}/config/${s}`}>
                <span className="tab-num">{SECTIONS.indexOf(s) + 1}</span>{ENTITY_UI[s].label}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
      <p className="muted">{ui.help}</p>
      <EntityManager key={section} envId={env._id} entity={section} bulk />
    </div>
  );
}
