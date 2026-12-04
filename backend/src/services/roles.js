import { Role, User } from '../models/index.js';

/**
 * Roles: who may do what in an environment. Default roles exist in every
 * environment (seeded the first time the environment's roles are read, and when
 * the environment is created) and are locked. Custom roles can be added.
 * No login: the UI sends the chosen role in X-Role and the API enforces it.
 * Callers that send no X-Role (Beacon, scripts) are not restricted by role.
 */
export const AREAS = [
  ['patients', 'Patients'],
  ['schedule', 'Schedule'],
  ['configuration', 'Configuration'],
  ['billing', 'Billing and banking'],
  ['imports', 'Data imports'],
  ['exceptions', 'Exceptions and workflows'],
  ['audit', 'Audit log'],
];
export const AREA_KEYS = AREAS.map(([k]) => k);
export const LEVELS = ['none', 'view', 'edit'];

const P = (patients, schedule, configuration, billing, imports, exceptions, audit) => ({
  patients, schedule, configuration, billing, imports, exceptions, audit,
});
const [N, V, E] = LEVELS;

export const DEFAULT_ROLES = [
  { name: 'Admin', description: 'Full access. Edits roles and workflows.', permissions: P(E, E, E, E, E, E, V) },
  { name: 'Practice Manager', description: 'Runs the practice: all areas.', permissions: P(E, E, E, E, E, E, V) },
  { name: 'Administrative Staff', description: 'Patients, scheduling and imports; views setup and billing.', permissions: P(E, E, V, V, E, V, V) },
  { name: 'Clerical Staff', description: 'Scheduling and demographic updates only.', permissions: P(E, E, N, N, N, N, N) },
  { name: 'Front Desk Coordinator', description: 'Registration and scheduling; views setup and billing.', permissions: P(E, E, V, V, N, V, N) },
  { name: 'Supervising Provider', description: 'Clinical work and approvals of supervised activity.', permissions: P(E, V, V, N, N, E, V) },
  { name: 'Non-Supervising Provider', description: 'Clinical work; views setup.', permissions: P(E, V, V, N, N, V, N) },
  { name: 'Billing Specialist', description: 'Billing and banking; views patients and schedule.', permissions: P(V, V, N, E, N, V, V) },
];

/* The old fixed system roles, mapped once to the default roles for existing environments. */
const LEGACY = {
  Admin: 'Admin',
  Clinician: 'Non-Supervising Provider',
  'Clinical supervisor': 'Supervising Provider',
  'Office manager': 'Practice Manager',
  Scheduler: 'Front Desk Coordinator',
  'Billing user': 'Billing Specialist',
  'Front desk': 'Front Desk Coordinator',
};

const ENTITY_AREA = {
  practices: 'configuration', locations: 'configuration', departments: 'configuration', providers: 'configuration',
  'appointment-types': 'configuration', users: 'configuration', settings: 'configuration', roles: 'configuration',
  'billing-contacts': 'billing', 'payer-enrollments': 'billing', 'bank-accounts': 'billing',
  patients: 'patients', 'insurance-policies': 'patients', problems: 'patients', allergies: 'patients',
  medications: 'patients', immunizations: 'patients', 'lab-results': 'patients', 'clinical-notes': 'patients',
  appointments: 'schedule', imports: 'imports', exceptions: 'exceptions', workflows: 'exceptions',
};
export const areaOfSegment = (seg) => ENTITY_AREA[seg] || null;

/** Seeds the default roles once per environment. Existing users keep working: legacy role names are remapped. */
export async function ensureRoles(environmentId) {
  if (await Role.exists({ environmentId })) return;
  try {
    await Role.insertMany(DEFAULT_ROLES.map((r) => ({ ...r, environmentId, isDefault: true })), { ordered: false });
  } catch (e) {
    if (e?.code !== 11000 && !e?.writeErrors) throw e; // another request seeded at the same time
  }
  const users = await User.find({ environmentId });
  for (const u of users) {
    const role = LEGACY[u.role];
    const extra = (u.additionalRoles || []).map((r) => LEGACY[r] || r);
    if (role || extra.some((r, i) => r !== u.additionalRoles[i])) {
      if (role) u.role = role;
      u.additionalRoles = [...new Set(extra)].filter((r) => r !== u.role);
      await u.save();
    }
  }
}

export async function loadRoleByName(environmentId, name) {
  await ensureRoles(environmentId);
  return Role.findOne({ environmentId, name }).lean();
}

/**
 * Express middleware (after loadEnv): refuses a write when the role in X-Role
 * may not edit the area the path belongs to. Reads are never blocked.
 */
export async function enforceRole(req, res, next) {
  try {
    const roleName = req.get('X-Role');
    if (!roleName || ['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const seg = req.path.split('/').filter(Boolean)[0];
    const area = areaOfSegment(seg);
    if (!area) return next();
    if (seg === 'exceptions' && /\/decision$/.test(req.path)) return next(); // decided by the workflow level check
    const role = await loadRoleByName(req.env._id, roleName);
    if (!role) return res.status(403).json({ error: `Role "${roleName}" does not exist in this environment`, details: [{ code: 'ROLE_UNKNOWN', role: roleName }] });
    const level = role.permissions?.[area] || 'none';
    if (level !== 'edit') {
      const label = AREAS.find(([k]) => k === area)[1];
      return res.status(403).json({
        error: `${roleName} has ${level === 'view' ? 'view-only' : 'no'} access to ${label} and cannot make changes`,
        details: [{ code: 'ROLE_FORBIDDEN', role: roleName, area, level }],
      });
    }
    return next();
  } catch (e) {
    return next(e);
  }
}
