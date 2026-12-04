import { useSyncExternalStore } from 'react';

/** Name shown in the audit log for actions taken in the UI. */
export function getActor() {
  try {
    return localStorage.getItem('emr.actor') || '';
  } catch {
    return '';
  }
}
export function setActor(name) {
  try {
    localStorage.setItem('emr.actor', name);
  } catch {
    /* ignore */
  }
}

/**
 * Who the screen is acting as: a role (default Admin) and, optionally, one of the
 * environment's users. No login. The role is sent with every request and the API
 * refuses writes that the role may not make.
 */
const listeners = new Set();
let acting = readActing();
function readActing() {
  try {
    return { role: localStorage.getItem('emr.role') || 'Admin', user: localStorage.getItem('emr.user') || '' };
  } catch {
    return { role: 'Admin', user: '' };
  }
}
export function getActing() {
  return acting;
}
export function setActing(next) {
  acting = { ...acting, ...next };
  try {
    localStorage.setItem('emr.role', acting.role);
    localStorage.setItem('emr.user', acting.user);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}
export function useActing() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => acting);
}

/**
 * Small fetch wrapper. Throws an Error with .status and .details
 * (the backend's integrity errors) when the response is not OK.
 */
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Actor': `ui:${getActor() || 'user'}`,
      'X-Role': acting.role,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const err = new Error(data?.error || `${res.status} ${res.statusText}`);
    err.status = res.status;
    err.details = data?.details;
    throw err;
  }
  return data;
}

export const envPath = (envId, rest = '') => `/environments/${envId}${rest}`;
