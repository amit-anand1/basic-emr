import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { api, useActing } from './api.js';

/** Which access area a record type or page belongs to (same map as the API). */
export const AREA_OF_ENTITY = {
  practices: 'configuration', locations: 'configuration', departments: 'configuration', providers: 'configuration',
  'appointment-types': 'configuration', users: 'configuration', settings: 'configuration',
  'billing-contacts': 'billing', 'payer-enrollments': 'billing', 'bank-accounts': 'billing',
  patients: 'patients', 'insurance-policies': 'patients', problems: 'patients', allergies: 'patients',
  medications: 'patients', immunizations: 'patients', 'lab-results': 'patients', 'clinical-notes': 'patients',
  appointments: 'schedule',
};
export const AREA_OF_PAGE = {
  config: 'configuration', roles: 'configuration', exceptions: 'exceptions', workflows: 'exceptions',
  import: 'imports', patients: 'patients', schedule: 'schedule', audit: 'audit',
};

/* Roles of each environment, cached and shared by every component. */
const cache = new Map(); // envId -> { roles: [] | null }
const subs = new Set();
const notify = () => subs.forEach((s) => s());
let version = 0;

export function refreshRoles(envId) {
  return api(`/environments/${envId}/roles`).then((roles) => {
    cache.set(envId, { roles });
    version += 1;
    notify();
    return roles;
  });
}

export function useRoles(envId) {
  useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => version);
  const entry = cache.get(envId);
  useEffect(() => {
    if (envId && !cache.has(envId)) {
      cache.set(envId, { roles: null });
      refreshRoles(envId).catch(() => cache.delete(envId));
    }
  }, [envId]);
  return entry?.roles || null;
}

/** What the acting role may do here: level(area) is 'none' | 'view' | 'edit'. */
export function useAccess(envId) {
  const roles = useRoles(envId);
  const { role } = useActing();
  const me = roles?.find((r) => r.name === role);
  const level = useCallback((area) => {
    if (!roles || !area) return 'edit'; // until roles load, do not hide anything
    return me?.permissions?.[area] || 'none';
  }, [roles, me]);
  return { role, roles, me, level, canEdit: (area) => level(area) === 'edit', canSee: (area) => level(area) !== 'none' };
}
