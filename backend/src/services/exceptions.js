import { Exception, AppointmentType } from '../models/index.js';
import { record } from './audit.js';
import { plain } from '../utils.js';

/**
 * The EMR keeps an approval queue but does not decide what is "non-standard".
 * Whoever makes the change (a person or Beacon) raises the exception; the EMR
 * stores it, marks the record "Pending approval" and waits for a human decision.
 */

/** Records an exception. Open exceptions for the same record and field are superseded. */
export async function raiseException(env, input, actor) {
  const {
    kind = 'NON_STANDARD_CONFIGURATION', entityType, entityKey, field = '', standardValue = null,
    requestedValue = null, scope = '', reason = '', owner = '',
  } = input;
  const open = await Exception.find({
    environmentId: env._id, entityType, entityKey, field, status: { $in: ['Pending', 'Approved'] },
  });
  for (const ex of open) {
    const before = plain(ex);
    Object.assign(ex, { status: 'Superseded', decidedBy: actor, decidedAt: new Date(), decisionComment: 'Replaced by a newer request' });
    await ex.save();
    await record({
      environmentId: env._id, actor, action: 'exception.superseded',
      entityType: 'exception', entityKey: String(ex._id), before, after: plain(ex),
    });
  }
  const ex = await Exception.create({
    environmentId: env._id, kind, entityType, entityKey, field, standardValue, requestedValue, scope, reason, owner, raisedBy: actor,
  });
  if (entityType === 'appointmentType') {
    await AppointmentType.updateOne({ environmentId: env._id, code: entityKey }, { approvalStatus: 'Pending approval' });
  }
  await record({
    environmentId: env._id, actor, action: 'exception.raised',
    entityType: 'exception', entityKey: String(ex._id), after: plain(ex),
  });
  return ex;
}

/**
 * Backwards-compatible shortcut used by the appointment-type routes: when the
 * caller sends an exceptionReason, the type is queued for approval. No reason → nothing happens.
 */
export async function raiseForAppointmentType(env, apptType, actor, body = {}) {
  const reason = String(body.exceptionReason || '').trim();
  if (!reason) return null;
  return raiseException(env, {
    entityType: 'appointmentType',
    entityKey: apptType.code,
    field: 'durationMinutes',
    standardValue: body.standardDurationMinutes ?? null,
    requestedValue: apptType.durationMinutes,
    scope: apptType.locationCodes?.length ? `Locations: ${apptType.locationCodes.join(', ')}` : 'All locations',
    reason,
    owner: body.exceptionOwner || 'Configuration reviewer',
  }, actor);
}

/** Applies a human decision to a pending exception. */
export async function decideException(env, ex, decision, comment, actor) {
  const before = plain(ex);
  Object.assign(ex, { status: decision, decidedBy: actor, decidedAt: new Date(), decisionComment: comment || '' });
  await ex.save();
  if (ex.entityType === 'appointmentType') {
    await AppointmentType.updateOne(
      { environmentId: env._id, code: ex.entityKey },
      { approvalStatus: decision === 'Approved' ? 'Approved exception' : 'Rejected' },
    );
  }
  await record({
    environmentId: env._id, actor, action: `exception.${decision.toLowerCase()}`,
    entityType: 'exception', entityKey: String(ex._id), before, after: plain(ex),
  });
  return ex;
}
