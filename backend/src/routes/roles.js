import { Router } from 'express';
import { Role, User, Workflow } from '../models/index.js';
import { AREA_KEYS, LEVELS, DEFAULT_ROLES, ensureRoles } from '../services/roles.js';
import { record } from '../services/audit.js';
import { ah, actorOf, plain, HttpError } from '../utils.js';

/* Roles of one environment (mounted at /api/environments/:envId/roles). */
export const rolesRouter = Router({ mergeParams: true });
/* Approval workflows (mounted at /api/environments/:envId/workflows). */
export const workflowsRouter = Router({ mergeParams: true });

const fail = (field, code, message) => new HttpError(422, 'Integrity check failed', [{ field, code, message }]);
const order = new Map(DEFAULT_ROLES.map((r, i) => [r.name, i]));

function cleanPermissions(input = {}) {
  const out = {};
  for (const area of AREA_KEYS) {
    const v = String(input[area] ?? 'none').toLowerCase();
    if (!LEVELS.includes(v)) throw fail(`permissions.${area}`, 'INVALID_VALUE', `Access to ${area} must be one of: ${LEVELS.join(', ')} (got "${input[area]}")`);
    out[area] = v;
  }
  return out;
}

rolesRouter.get('/', ah(async (req, res) => {
  await ensureRoles(req.env._id);
  const roles = await Role.find({ environmentId: req.env._id }).lean();
  const users = await User.find({ environmentId: req.env._id }).select('role additionalRoles').lean();
  const count = (n) => users.filter((u) => u.role === n || (u.additionalRoles || []).includes(n)).length;
  roles.sort((a, b) => (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99) || a.name.localeCompare(b.name));
  res.json(roles.map((r) => ({ name: r.name, description: r.description, isDefault: r.isDefault, permissions: r.permissions, userCount: count(r.name) })));
}));

rolesRouter.post('/', ah(async (req, res) => {
  await ensureRoles(req.env._id);
  const b = req.body || {};
  const name = String(b.name || '').trim();
  if (!name) throw fail('name', 'REQUIRED', 'Role name is required');
  const exists = await Role.findOne({ environmentId: req.env._id, name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  if (exists) throw fail('name', 'DUPLICATE_KEY', `Role "${name}" already exists`);
  const role = await Role.create({
    environmentId: req.env._id, name, description: b.description || '', isDefault: false, permissions: cleanPermissions(b.permissions),
  });
  await record({ environmentId: req.env._id, actor: actorOf(req), action: 'role.created', entityType: 'role', entityKey: name, after: plain(role) });
  res.status(201).json(role);
}));

async function customRole(req) {
  await ensureRoles(req.env._id);
  const role = await Role.findOne({ environmentId: req.env._id, name: req.params.name });
  if (!role) throw new HttpError(404, `Role "${req.params.name}" not found`);
  if (role.isDefault) throw new HttpError(409, `"${role.name}" is a default role and cannot be changed`, [{ code: 'ROLE_LOCKED' }]);
  return role;
}

rolesRouter.put('/:name', ah(async (req, res) => {
  const role = await customRole(req);
  const before = plain(role);
  const b = req.body || {};
  if (b.name !== undefined && b.name !== role.name) throw fail('name', 'KEY_IMMUTABLE', `The role name cannot be changed (was "${role.name}")`);
  if (b.description !== undefined) role.description = b.description;
  if (b.permissions !== undefined) role.permissions = cleanPermissions({ ...role.permissions, ...b.permissions });
  role.markModified('permissions');
  await role.save();
  await record({ environmentId: req.env._id, actor: actorOf(req), action: 'role.updated', entityType: 'role', entityKey: role.name, before, after: plain(role) });
  res.json(role);
}));

rolesRouter.delete('/:name', ah(async (req, res) => {
  const role = await customRole(req);
  const held = await User.countDocuments({ environmentId: req.env._id, $or: [{ role: role.name }, { additionalRoles: role.name }] });
  if (held) throw new HttpError(409, `Cannot delete "${role.name}": ${held} user(s) hold it`, [{ entity: 'users', field: 'role', count: held }]);
  const wf = await Workflow.countDocuments({ environmentId: req.env._id, 'levels.role': role.name });
  if (wf) throw new HttpError(409, `Cannot delete "${role.name}": an approval workflow uses it`, [{ entity: 'workflows', field: 'levels.role', count: wf }]);
  await role.deleteOne();
  await record({ environmentId: req.env._id, actor: actorOf(req), action: 'role.deleted', entityType: 'role', entityKey: role.name, before: plain(role) });
  res.status(204).end();
}));

/* ---------------- Workflows ---------------- */
export const WORKFLOW_KEYS = { appointmentTypeApproval: 'Custom appointment type approval' };

workflowsRouter.get('/', ah(async (req, res) => {
  const rows = await Workflow.find({ environmentId: req.env._id }).lean();
  res.json(rows.map((w) => ({ key: w.key, name: w.name, levels: w.levels, updatedBy: w.updatedBy, updatedAt: w.updatedAt })));
}));

workflowsRouter.put('/:key', ah(async (req, res) => {
  const { key } = req.params;
  if (!WORKFLOW_KEYS[key]) throw new HttpError(404, `Unknown workflow "${key}". Available: ${Object.keys(WORKFLOW_KEYS).join(', ')}`);
  await ensureRoles(req.env._id);
  const raw = req.body?.levels;
  const names = (Array.isArray(raw) ? raw : []).map((l) => String(typeof l === 'string' ? l : l?.role || '').trim());
  if (names.length !== 2 || names.some((n) => !n)) throw fail('levels', 'REQUIRED', 'Two approval levels are required: level 1 role and level 2 role');
  if (names[0] === names[1]) throw fail('levels', 'INVALID_VALUE', 'Level 1 and level 2 must be different roles');
  const known = new Set((await Role.find({ environmentId: req.env._id }).select('name').lean()).map((r) => r.name));
  names.forEach((n, i) => { if (!known.has(n)) throw fail(`levels[${i}]`, 'UNKNOWN_REFERENCE', `Role "${n}" does not exist in this environment`); });
  const before = plain(await Workflow.findOne({ environmentId: req.env._id, key }));
  const wf = await Workflow.findOneAndUpdate(
    { environmentId: req.env._id, key },
    { name: WORKFLOW_KEYS[key], levels: names.map((role, i) => ({ level: i + 1, role })), updatedBy: actorOf(req) },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  await record({ environmentId: req.env._id, actor: actorOf(req), action: 'workflow.updated', entityType: 'workflow', entityKey: key, before, after: plain(wf) });
  res.json(wf);
}));

workflowsRouter.delete('/:key', ah(async (req, res) => {
  const wf = await Workflow.findOne({ environmentId: req.env._id, key: req.params.key });
  if (!wf) throw new HttpError(404, 'Workflow not set');
  await wf.deleteOne();
  await record({ environmentId: req.env._id, actor: actorOf(req), action: 'workflow.cleared', entityType: 'workflow', entityKey: req.params.key, before: plain(wf) });
  res.status(204).end();
}));
