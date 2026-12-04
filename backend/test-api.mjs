// Throwaway API smoke test: in-memory MongoDB, never touches MONGO_URI/Atlas.
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createApp } from './src/app.js';

process.env.NODE_ENV = 'test';
const mem = await MongoMemoryServer.create();
await mongoose.connect(mem.getUri('emr_test'));
const server = createApp().listen(0);
const API = `http://localhost:${server.address().port}/api`;
let fails = 0;
const H = { 'Content-Type': 'application/json', 'X-Actor': 'test' };
async function call(method, path, body) {
  const r = await fetch(API + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  return { status: r.status, data: t ? (r.headers.get('content-type')?.includes('json') ? JSON.parse(t) : t) : null };
}
function check(name, cond, extra) {
  if (!cond) fails++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra !== undefined ? `  -> ${JSON.stringify(extra).slice(0, 400)}` : ''}`);
}

const env = (await call('POST', '/environments', { name: 'Test Env', organization: { specialty: 'Orthopedics' } })).data;
const b = `/environments/${env._id}`;
check('env created empty (no template types)', (await call('GET', `${b}/appointment-types`)).data.length === 0);
check('templates endpoint gone', (await call('GET', '/templates')).status === 404);
const roles = await call('GET', `${b}/roles`);
check('8 default roles seeded per environment', roles.data.length === 8 && roles.data.every((x) => x.isDefault) && roles.data[0].name === 'Admin', roles.data.map((x) => x.name));

let r = await call('POST', `${b}/practices`, { practiceId: 'GRP', legalName: 'Group LLC', taxId: '84-1234567', groupNpi: '1234567893' });
check('practice create', r.status === 201, r.data);
r = await call('POST', `${b}/locations`, { code: 'WEST', name: 'West', practiceId: 'GRP', placeOfService: '11' });
check('location with practice', r.status === 201, r.data);
r = await call('POST', `${b}/locations`, { code: 'BAD', name: 'Bad', practiceId: 'NOPE' });
check('location unknown practice -> UNKNOWN_REFERENCE', r.status === 422 && r.data.details[0].code === 'UNKNOWN_REFERENCE', r.data);
await call('POST', `${b}/departments`, { code: 'D1', name: 'Dept', locationCode: 'WEST' });
r = await call('POST', `${b}/providers`, { providerId: 'P1', name: 'Sup', npi: '1234567890', locationCodes: 'West', practiceId: 'GRP' });
check('provider', r.status === 201, r.data);
r = await call('POST', `${b}/providers`, { providerId: 'P2', name: 'Sub', npi: '1234567891', supervisingProviderId: 'P1' });
check('provider with supervisor', r.status === 201 && r.data.supervisingProviderId === 'P1', r.data);
r = await call('POST', `${b}/users`, { username: 'u1', role: 'Non-Supervising Provider', additionalRoles: 'supervising provider;practice manager', jobTitle: 'Supervising Provider', providerId: 'P1' });
check('user multi-role normalised', r.status === 201 && r.data.additionalRoles.join() === 'Supervising Provider,Practice Manager', r.data);
r = await call('POST', `${b}/users`, { username: 'u2', role: 'Non-Supervising Provider', additionalRoles: 'Wizard' });
check('user bad additional role -> INVALID_VALUE', r.status === 422 && r.data.details[0].code === 'INVALID_VALUE', r.data);
r = await call('POST', `${b}/settings`, { settingId: 'S1', category: 'documentation', name: 'Default note template', value: 'SOAP', locationCode: 'WEST' });
check('setting', r.status === 201 && r.data.category === 'Documentation', r.data);

r = await call('POST', `${b}/appointment-types`, { code: 'STD', name: 'Std', category: 'NEW_PATIENT', durationMinutes: 45 });
check('appt type without reason -> Standard', r.data.approvalStatus === 'Standard', r.data);
r = await call('POST', `${b}/appointment-types`, { code: 'NS', name: 'Short', category: 'NEW_PATIENT', durationMinutes: 30, locationCodes: ['WEST'], standardDurationMinutes: 45, exceptionReason: 'kickoff' });
check('appt type with reason -> Pending approval', r.data.approvalStatus === 'Pending approval', r.data);
let ex = (await call('GET', `${b}/exceptions?status=Pending`)).data;
check('exception queued with standard value', ex.length === 1 && ex[0].standardValue === 45 && ex[0].requestedValue === 30, ex);
r = await call('POST', `${b}/exceptions`, { entityType: 'user', entityKey: 'u1', field: 'role', requestedValue: 'Admin', reason: 'security review', owner: 'Security reviewer' });
check('generic exception raised', r.status === 201 && r.data.owner === 'Security reviewer', r.data);
r = await call('POST', `${b}/exceptions/${ex[0]._id}/decision`, { decision: 'Approved' });
check('decision -> Approved exception', (await call('GET', `${b}/appointment-types/NS`)).data.approvalStatus === 'Approved exception');

r = await call('POST', `${b}/billing-contacts`, { contactId: 'C1', locationCode: 'WEST', contactType: 'medicaid', name: 'Pat' });
check('billing contact', r.status === 201 && r.data.contactType === 'Medicaid', r.data);
r = await call('POST', `${b}/payer-enrollments`, { enrollmentId: 'E1', payerName: 'Medicare', payerType: 'Medicare', locationCode: 'WEST', providerId: 'P1', effectiveDate: '2027-04-01' });
check('payer enrollment default status', r.status === 201 && r.data.status === 'Not started', r.data);
r = await call('POST', `${b}/bank-accounts`, { accountId: 'B1', practiceId: 'GRP', locationCode: 'WEST', bankName: 'Bank', routingNumber: '021000022', accountLast4: '6789', eftStatus: 'Pending', remittancePreference: 'ERA' });
check('bank account stores bad checksum (Beacon checks it)', r.status === 201, r.data);

// File import: CSV text with headers in client naming
const csv = ['Patient_ID,First_Name,Last_Name,Date_of_Birth,Address_Line1,City,State,ZIP,Department'];
for (let i = 1; i <= 1200; i++) csv.push(`PT${String(i).padStart(4, '0')},A${i},B,1980-01-01,1 Main,Springfield,IL,62701,D1`);
csv.push('PT0005,Dup,Dup,1980-01-01,,,,,D1');
csv.push('PT9999,No,Dob,,,,,,D1');
r = await call('POST', `${b}/imports`, { entity: 'patients', file: { name: 'patients.csv', text: csv.join('\n') }, dryRun: true });
check('file dry run 1202 rows', r.status === 201 && r.data.summary.rejected === 2 && r.data.stats.rowsPerSecond > 0 && r.data.resultsTruncated, { s: r.data.summary, st: r.data.stats });
r = await call('POST', `${b}/imports`, { entity: 'patients', file: { name: 'patients.csv', text: csv.join('\n') } });
check('file load 1200', r.data.summary.loaded === 1200 && r.data.stats.errorsByCode.DUPLICATE_KEY === 1 && r.data.stats.errorsByCode.REQUIRED === 1, r.data.stats);
const batchId = r.data._id;
const p = (await call('GET', `${b}/patients/PT0001`)).data;
check('address stored', p.zip === '62701' && p.city === 'Springfield', p);
r = await call('GET', `${b}/imports/${batchId}/errors.csv`);
check('errors.csv', typeof r.data === 'string' && r.data.includes('DUPLICATE_KEY') && r.data.split('\n').length === 4, r.data);

// Rows with client headers are auto-mapped
r = await call('POST', `${b}/imports`, { entity: 'insurance-policies', rows: [
  { Policy_ID: 'INS1', Patient_ID: 'PT0001', Payer: 'Aetna', Member_ID: 'M1', Priority: 'primary', Effective_Date: '2025-01-01' },
  { Policy_ID: 'INS2', Patient_ID: 'PT0001', Payer: 'BCBS', Member_ID: 'M2', Priority: 'Primary' },
  { Policy_ID: 'INS3', Patient_ID: 'PT9000', Payer: 'BCBS' },
] });
check('insurance auto-map; 2 primaries accepted (Beacon checks), orphan rejected', r.data.summary.loaded === 2 && r.data.results.find((x) => x.key === 'INS3')?.errors[0].code === 'UNKNOWN_REFERENCE', r.data);

// Clinical records
for (const [ent, row] of [
  ['problems', { problemId: 'PR1', patientId: 'PT0001', type: 'Diagnosis', code: 'F32.1', description: 'MDD' }],
  ['allergies', { allergyId: 'AL1', patientId: 'PT0001', substance: 'Penicillin' }],
  ['medications', { medicationId: 'M1', patientId: 'PT0001', name: 'Sertraline 50 mg', rxnormCode: '312940' }],
  ['immunizations', { immunizationId: 'I1', patientId: 'PT0001', vaccine: 'Influenza', cvxCode: '141', administeredDate: '2025-10-01' }],
  ['lab-results', { labResultId: 'L1', patientId: 'PT0001', testName: 'HbA1c', loincCode: '4548-4', value: '6.1', unit: '%' }],
  ['clinical-notes', { noteId: 'N1', patientId: 'PT0001', noteDate: '2025-10-01', text: 'Seen.' }],
]) {
  r = await call('POST', `${b}/${ent}`, row);
  check(`${ent} create`, r.status === 201, r.data);
}
r = await call('POST', `${b}/problems`, { problemId: 'PR2', patientId: 'PT0001', description: 'x', onsetDate: '0000-00-00' });
check('clinical bad date -> INVALID_FORMAT', r.status === 422 && r.data.details[0].code === 'INVALID_FORMAT', r.data);
r = await call('GET', `${b}/medications?patientId=PT0001`);
check('filter by patient', r.data.length === 1);
r = await call('DELETE', `${b}/patients/PT0001`);
check('patient delete blocked by chart records', r.status === 409, r.data);
r = await call('POST', `${b}/imports/${batchId}/rollback`);
check('rollback blocked by dependents', r.status === 409, r.data);

r = await call('POST', `${b}/imports`, { entity: 'patients', file: { name: 'x.xml', text: '<a/>' } });
check('XML rejected with 415', r.status === 415, r.data);

// XLSX via base64
const XLSX = (await import('xlsx'));
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Info']]), 'Instructions');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Allergy_ID', 'Patient_ID', 'Allergen'], ['AL9', 'PT0002', 'Latex'], ['', '', '']]), 'Allergies');
const b64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
r = await call('POST', `${b}/imports`, { entity: 'allergies', file: { name: 'a.xlsx', base64: b64, sheet: 'allergies' } });
check('xlsx base64 import by sheet', r.status === 201 && r.data.summary.loaded === 1 && r.data.summary.total === 1, r.data);

// Vocabulary-alignment additions: transactionType, specialty, data export
r = await call('POST', `${b}/payer-enrollments`, { enrollmentId: 'E2', payerName: 'Aetna', transactionType: 'ERA' });
check('enrollment transactionType ERA stored', r.status === 201 && r.data.transactionType === 'ERA', r.data);
r = await call('POST', `${b}/payer-enrollments`, { enrollmentId: 'E3', payerName: 'Aetna', transactionType: 'Foo' });
check('enrollment bad transactionType -> INVALID_VALUE', r.status === 422 && r.data.details[0].code === 'INVALID_VALUE' && r.data.details[0].field === 'transactionType', r.data);
r = await call('POST', `${b}/imports`, { entity: 'payer-enrollments', rows: [{ Enrollment_ID: 'E4', Payer_Name: 'Aetna', Transaction_Type: 'claims (edi)' }] });
check('enrollment transaction type via import alias, case-normalised', r.data.summary.loaded === 1 && (await call('GET', `${b}/payer-enrollments/E4`)).data.transactionType === 'Claims (EDI)', r.data);
r = await call('POST', `${b}/providers`, { providerId: 'P3', name: 'Spec', npi: '1234567892', specialty: 'Orthopedics' });
check('provider specialty stored', r.status === 201 && r.data.specialty === 'Orthopedics', r.data);
check('provider specialty returned on GET', (await call('GET', `${b}/providers/P3`)).data.specialty === 'Orthopedics');
r = await call('GET', `${b}/exports/patients.csv`);
check('patients.csv export', r.status === 200 && typeof r.data === 'string' && r.data.split('\n')[0].startsWith('patientId,') && r.data.trim().split('\n').length === 1201, r.data?.slice?.(0, 200));
r = await call('GET', `${b}/exports/providers.csv`);
check('providers.csv export has specialty column', r.status === 200 && r.data.split('\n')[0].includes('specialty') && r.data.includes('Orthopedics'), r.data);
check('unknown export entity -> 404', (await call('GET', `${b}/exports/nope.csv`)).status === 404);
r = await call('GET', `${b}/exports/activity-report.csv`);
check('activity-report.csv still served', r.status === 200 && r.data.startsWith('Activity_Date'), r.data);
r = await call('GET', '/schema');
check('schema labels renamed, keys unchanged', r.data.entities.find((e) => e.entity === 'bank-accounts')?.label === 'Deposit accounts' && r.data.entities.find((e) => e.entity === 'problems')?.label === 'Problem list');

r = await call('GET', `${b}/summary`);
check('summary counts new entities', r.data.counts['clinical-notes'] === 1 && r.data.counts.practices === 1 && !('template' in r.data), r.data);
r = await call('GET', '/schema');
check('schema lists 19 entities', r.data.entities.length === 19, r.data.entities.map((e) => e.entity));
// client-track fields: department group/address, provider entity/taxonomy, patient middle name, appointment duration
const env2 = (await call('POST', '/environments', { name: 'IM Env', organization: { specialty: 'Internal Medicine' } })).data;
const b2 = `/environments/${env2._id}`;
await call('POST', `${b2}/locations`, { code: 'BAYSIDE', name: 'Bayside' });
r = await call('POST', `${b2}/departments`, { code: 'HCH-6', name: 'HCH_Bayside', locationCode: 'BAYSIDE', departmentGroup: 'HCH', address: '14808 49TH ST N', city: 'CLEARWATER', state: 'FL', zip: '33762-2835', phone: '(727) 453-7866' });
check('department keeps group and address', r.status === 201 && r.data.departmentGroup === 'HCH' && r.data.city === 'CLEARWATER', r.data);
r = await call('POST', `${b2}/providers`, { providerId: 'PRV-6', name: 'Lana Fitzgerald', npi: '1386010957', entityType: 'Person', taxonomyCode: '363LF0000X' });
check('provider keeps entity type and taxonomy', r.status === 201 && r.data.taxonomyCode === '363LF0000X', r.data);
await call('POST', `${b2}/appointment-types`, { code: 'FU30', name: 'Follow-Up', category: 'FOLLOW_UP', durationMinutes: 30 });
await call('POST', `${b2}/patients`, { patientId: '100001', firstName: 'John', middleName: 'A', lastName: 'Smith', dateOfBirth: '1981-02-02', departmentCode: 'HCH-6' });
r = await call('POST', `${b2}/appointments`, { appointmentId: 'A100001-20261207', patientId: '100001', providerId: 'PRV-6', departmentCode: 'HCH-6', appointmentTypeCode: 'FU30', date: '2026-12-07', time: '09:00', durationMinutes: '30' });
check('appointment keeps duration and patient keeps middle name', r.status === 201 && r.data.durationMinutes === 30 && (await call('GET', `${b2}/patients`)).data[0].middleName === 'A', r.data);

// ---- roles, acting role enforcement, two-level approval workflow ----
const asRole = (role) => ({ 'Content-Type': 'application/json', 'X-Actor': 'ui:test', 'X-Role': role });
async function callAs(role, method, path, body) {
  const r = await fetch(API + path, { method, headers: asRole(role), body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  return { status: r.status, data: t ? JSON.parse(t) : null };
}
r = await call('GET', `${b2}/roles`);
check('default roles exist in a new environment', r.data.length === 8 && r.data.some((x) => x.name === 'Clerical Staff'), r.data);
r = await call('PUT', `${b2}/roles/Admin`, { description: 'x' });
check('default role is locked', r.status === 409, r.data);
r = await call('POST', `${b2}/roles`, { name: 'Intake Nurse', description: 'Custom', permissions: { patients: 'edit', schedule: 'view', configuration: 'wizard' } });
check('custom role with bad access level -> INVALID_VALUE', r.status === 422 && r.data.details[0].code === 'INVALID_VALUE', r.data);
r = await call('POST', `${b2}/roles`, { name: 'Intake Nurse', description: 'Custom', permissions: { patients: 'edit', schedule: 'view' } });
check('custom role created (missing areas = none)', r.status === 201 && r.data.permissions.billing === 'none' && !r.data.isDefault, r.data);
r = await call('POST', `${b2}/roles`, { name: 'intake nurse' });
check('duplicate role name (any case) -> DUPLICATE_KEY', r.status === 422 && r.data.details[0].code === 'DUPLICATE_KEY', r.data);
r = await call('POST', `${b2}/users`, { username: 'in1', role: 'Intake Nurse' });
check('user can hold a custom role', r.status === 201, r.data);
r = await call('POST', `${b2}/users`, { username: 'in2', role: 'Clinician' });
check('old system role no longer valid -> INVALID_VALUE', r.status === 422 && r.data.details[0].code === 'INVALID_VALUE', r.data);
r = await call('DELETE', `${b2}/roles/Intake%20Nurse`);
check('role held by a user cannot be deleted', r.status === 409, r.data);

r = await callAs('Clerical Staff', 'POST', `${b2}/locations`, { code: 'NOPE', name: 'No' });
check('Clerical Staff cannot change configuration (403)', r.status === 403 && r.data.details[0].code === 'ROLE_FORBIDDEN', r.data);
r = await callAs('Clerical Staff', 'POST', `${b2}/patients`, { patientId: '100002', firstName: 'Ann', lastName: 'Lee', dateOfBirth: '1990-01-01', departmentCode: 'HCH-6' });
check('Clerical Staff can register patients', r.status === 201, r.data);
r = await callAs('Billing Specialist', 'POST', `${b2}/patients`, { patientId: '100003', firstName: 'Bo', lastName: 'Lee', dateOfBirth: '1990-01-01', departmentCode: 'HCH-6' });
check('view-only role cannot write (Billing Specialist, patients)', r.status === 403 && r.data.details[0].level === 'view', r.data);
r = await callAs('Billing Specialist', 'GET', `${b2}/patients`);
check('view-only role can read', r.status === 200 && r.data.length === 2, r.data);
r = await callAs('Admin', 'POST', `${b2}/locations`, { code: 'ADMINLOC', name: 'Admin loc' });
check('Admin can change configuration', r.status === 201, r.data);
r = await callAs('Wizard', 'POST', `${b2}/locations`, { code: 'W', name: 'W' });
check('unknown role refused', r.status === 403 && r.data.details[0].code === 'ROLE_UNKNOWN', r.data);

r = await callAs('Admin', 'PUT', `${b2}/workflows/appointmentTypeApproval`, { levels: ['Supervising Provider', 'Supervising Provider'] });
check('workflow needs two different roles', r.status === 422, r.data);
r = await callAs('Admin', 'PUT', `${b2}/workflows/appointmentTypeApproval`, { levels: ['Supervising Provider', 'Nobody'] });
check('workflow role must exist -> UNKNOWN_REFERENCE', r.status === 422 && r.data.details[0].code === 'UNKNOWN_REFERENCE', r.data);
r = await callAs('Clerical Staff', 'PUT', `${b2}/workflows/appointmentTypeApproval`, { levels: ['Supervising Provider', 'Practice Manager'] });
check('Clerical Staff cannot edit workflows', r.status === 403, r.data);
r = await callAs('Admin', 'PUT', `${b2}/workflows/appointmentTypeApproval`, { levels: ['Supervising Provider', 'Practice Manager'] });
check('workflow set: level 1 Supervising Provider, level 2 Practice Manager', r.status === 200 && r.data.levels.length === 2, r.data);
await call('POST', `${b2}/appointment-types`, { code: 'FU15', name: 'Follow-Up 15', category: 'FOLLOW_UP', durationMinutes: 15, standardDurationMinutes: 30, exceptionReason: 'client export' });
let wx = (await call('GET', `${b2}/exceptions?status=Pending`)).data.find((x) => x.entityKey === 'FU15');
check('exception follows the workflow (level 1, owner = role)', wx.currentLevel === 1 && wx.owner === 'Supervising Provider' && wx.workflow[1].status === 'Waiting', wx);
r = await callAs('Practice Manager', 'POST', `${b2}/exceptions/${wx._id}/decision`, { decision: 'Approved' });
check('level 2 role cannot approve level 1 (403)', r.status === 403 && r.data.details[0].code === 'NOT_APPROVER', r.data);
r = await callAs('Admin', 'POST', `${b2}/exceptions/${wx._id}/decision`, { decision: 'Approved' });
check('Admin has no override', r.status === 403, r.data);
r = await callAs('Supervising Provider', 'POST', `${b2}/exceptions/${wx._id}/decision`, { decision: 'Approved', comment: 'ok' });
check('level 1 approved -> still Pending at level 2', r.status === 200 && r.data.status === 'Pending' && r.data.currentLevel === 2 && r.data.owner === 'Practice Manager', r.data);
check('appointment type still Pending approval after level 1', (await call('GET', `${b2}/appointment-types/FU15`)).data.approvalStatus === 'Pending approval');
r = await callAs('Supervising Provider', 'POST', `${b2}/exceptions/${wx._id}/decision`, { decision: 'Approved' });
check('level 1 role cannot approve level 2', r.status === 403, r.data);
r = await callAs('Practice Manager', 'POST', `${b2}/exceptions/${wx._id}/decision`, { decision: 'Approved' });
check('level 2 approved -> Approved', r.status === 200 && r.data.status === 'Approved' && r.data.workflow.every((w) => w.status === 'Approved'), r.data);
check('appointment type becomes Approved exception', (await call('GET', `${b2}/appointment-types/FU15`)).data.approvalStatus === 'Approved exception');
await call('POST', `${b2}/appointment-types`, { code: 'OV15', name: 'Visit 15', category: 'OTHER', durationMinutes: 15, standardDurationMinutes: 30, exceptionReason: 'client export' });
wx = (await call('GET', `${b2}/exceptions?status=Pending`)).data.find((x) => x.entityKey === 'OV15');
r = await callAs('Supervising Provider', 'POST', `${b2}/exceptions/${wx._id}/decision`, { decision: 'Rejected' });
check('reject at level 1 closes it; level 2 skipped', r.status === 200 && r.data.status === 'Rejected' && r.data.workflow[1].status === 'Skipped', r.data);
r = await callAs('Admin', 'DELETE', `${b2}/roles/Supervising%20Provider`);
check('default role cannot be deleted', r.status === 409, r.data);
r = await call('DELETE', `${b2}/workflows/appointmentTypeApproval`);
check('workflow cleared', r.status === 204);
await call('POST', `${b2}/appointment-types`, { code: 'LAB15', name: 'Lab 15', category: 'OTHER', durationMinutes: 15, standardDurationMinutes: 30, exceptionReason: 'client export' });
wx = (await call('GET', `${b2}/exceptions?status=Pending`)).data.find((x) => x.entityKey === 'LAB15');
check('no workflow: single decision as before', wx.currentLevel === 0 && wx.workflow.length === 0, wx);
r = await call('POST', `${b2}/exceptions/${wx._id}/decision`, { decision: 'Approved' });
check('no workflow: approved in one step (no role header)', r.status === 200 && r.data.status === 'Approved', r.data);
await call('DELETE', b2);
r = await call('DELETE', b);
check('env delete cascades', r.status === 204 && (await mongoose.connection.db.collection('medications').countDocuments()) === 0);
check('env delete removes roles and workflows', (await mongoose.connection.db.collection('roles').countDocuments()) === 0 && (await mongoose.connection.db.collection('workflows').countDocuments()) === 0);

server.close();
await mongoose.disconnect();
await mem.stop();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
