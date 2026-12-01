/**
 * Fixed system roles and what each one can do — the EMR's own vocabulary.
 * A practice's job titles (e.g. "Front Desk Coordinator", "Supervising Provider")
 * are NOT known here; mapping them to these roles happens upstream (Beacon).
 * A user has one primary role and optional additional roles.
 */
export const PERMISSIONS = {
  'admin.users': 'Create and deactivate user accounts',
  'admin.configuration': 'Change locations, departments, appointment types and settings',
  'patients.register': 'Register patients and edit demographics',
  'patients.view': 'View patient demographics',
  'chart.view': 'View the clinical chart',
  'chart.edit': 'Document in the chart (problems, medications, notes…)',
  'chart.cosign': 'Co-sign notes of supervised clinicians',
  'schedule.book': 'Book, move and cancel appointments',
  'schedule.checkin': 'Check patients in and out',
  'billing.view': 'View insurance, payer enrollments and claims',
  'billing.manage': 'Manage payer enrollments, bank accounts and remittance',
  'reports.view': 'Run operational reports',
};

export const ROLE_CATALOG = [
  { role: 'Admin', permissions: ['admin.users', 'admin.configuration', 'patients.view', 'reports.view'] },
  { role: 'Clinician', permissions: ['patients.view', 'chart.view', 'chart.edit', 'schedule.book'] },
  { role: 'Clinical supervisor', permissions: ['chart.view', 'chart.cosign', 'reports.view'] },
  { role: 'Office manager', permissions: ['patients.view', 'schedule.book', 'reports.view', 'billing.view'] },
  { role: 'Scheduler', permissions: ['patients.view', 'schedule.book'] },
  { role: 'Billing user', permissions: ['patients.view', 'billing.view', 'billing.manage'] },
  { role: 'Front desk', permissions: ['patients.register', 'patients.view', 'schedule.book', 'schedule.checkin'] },
];
