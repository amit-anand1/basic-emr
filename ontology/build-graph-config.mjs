/**
 * Builds the Beacon (matrix) GraphConfig ontology for the Basic EMR onboarding
 * domain and writes it to basic-emr.graph-config.json.
 *
 *   node ontology/build-graph-config.mjs
 *
 * Shape follows bao-staging/apps/matrix/src/models/schema/graphConfig.js.
 * Field names deliberately match the EMR API (backend/src/services/registry.js)
 * so graph nodes map 1:1 to EMR records.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* ---------- helpers ---------- */
const p = (key, label, type = 'string', o = {}) => ({ key, label, type, ...o });
const req = (key, label, type = 'string', o = {}) => p(key, label, type, { required: true, indexed: true, ...o });
const en = (key, label, enumValues, o = {}) => p(key, label, 'enum', { enumValues, ...o });
const envId = req('environmentId', 'EMR environment ID', 'string', {
  description: 'The _id of the EMR environment this record lives in. Part of every scoped natural key.',
});
const active = p('active', 'Active', 'boolean', { default: true });
const emb = (...sourceProperties) => ({ enabled: true, sourceProperties });
const node = (key, label, description, level, parent, idProperties, properties, embedding = { enabled: false, sourceProperties: [] }) =>
  ({ key, label, description, level, ...(parent ? { parent } : {}), idProperties, properties, embedding });
const edge = (key, label, inverseLabel, from, to, cardinality, description, o = {}) =>
  ({ key, label, inverseLabel, description, directed: true, from, to, cardinality, containment: false, properties: [], ...o });

/* ---------- vocabularies (same values the EMR enforces) ---------- */
const ENV_STATUSES = ['Draft', 'Configuring', 'Migrating', 'Validating', 'Ready', 'Live'];
const CATEGORIES = ['NEW_PATIENT', 'FOLLOW_UP', 'OTHER'];
const ROLES = ['Admin', 'Clinician', 'Clinical supervisor', 'Office manager', 'Scheduler', 'Billing user', 'Front desk'];
const APPT_STATUSES = ['Scheduled', 'Checked in', 'Completed', 'Cancelled', 'No-show'];
const APPROVAL_STATUSES = ['Standard', 'Pending approval', 'Approved exception', 'Rejected'];
const EXCEPTION_STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'Superseded'];
const EMR_ERROR_CODES = ['REQUIRED', 'INVALID_FORMAT', 'INVALID_VALUE', 'UNKNOWN_REFERENCE', 'DUPLICATE_KEY', 'KEY_IMMUTABLE'];

const CONFIG_TYPES = ['Practice', 'Location', 'Department', 'Provider', 'AppointmentType', 'User', 'Setting', 'BillingContact', 'PayerEnrollment', 'BankAccount'];
const CHART_TYPES = ['InsurancePolicy', 'Problem', 'Allergy', 'Medication', 'Immunization', 'LabResult', 'ClinicalNote'];
const DATA_TYPES = ['Patient', 'Appointment', ...CHART_TYPES];
const EMR_RECORD_TYPES = [...CONFIG_TYPES, ...DATA_TYPES];

/* ================= NODE TYPES ================= */
const nodeTypes = [
  /* ----- level 0: roots ----- */
  node('Organization', 'Organization', 'The client practice being onboarded (e.g. Greenfield Behavioral Health Group).', 0, null,
    ['name'], [
      req('name', 'Organization name'),
      p('segment', 'Practice segment', 'string', { description: 'e.g. Small group' }),
      p('specialty', 'Specialty', 'string', { description: 'e.g. Behavioral Health' }),
    ], emb('name', 'specialty')),

  node('Template', 'Specialty template', 'A standard onboarding pattern pack for a specialty and segment (EMR templates such as bh-small-group). Holds the standards that deviations are measured against.', 0, null,
    ['templateId'], [
      req('templateId', 'Template ID', 'string', { description: 'e.g. bh-small-group' }),
      p('name', 'Template name'),
      p('specialty', 'Specialty'),
      p('segment', 'Segment'),
      p('standards', 'Standards', 'json', { description: 'e.g. { appointmentDurations: { NEW_PATIENT: 45, FOLLOW_UP: 30 } }' }),
    ], emb('name', 'specialty')),

  /* ----- level 1 ----- */
  node('Environment', 'EMR environment', 'One client build inside the EMR. Everything configured or migrated for the client lives inside it.', 1, 'Organization',
    ['environmentId'], [
      req('environmentId', 'EMR environment ID'),
      req('name', 'Environment name'),
      en('status', 'Lifecycle status', ENV_STATUSES, { default: 'Draft', indexed: true }),
      p('targetGoLive', 'Target go-live', 'date'),
      p('description', 'Description'),
    ]),

  node('StandardPattern', 'Standard pattern', 'A reusable delivery rule from past onboardings (Knowledge Patterns sheet), e.g. "New patient consultation = 45 minutes; any change needs reviewer approval".', 1, 'Template',
    ['templateId', 'patternId'], [
      req('templateId', 'Template ID'),
      req('patternId', 'Pattern ID', 'string', { description: 'e.g. P-001' }),
      p('area', 'Area', 'string', { description: 'e.g. Appointment type, Provider, Migration' }),
      req('pattern', 'Standard pattern', 'string', { indexed: false }),
      p('applicability', 'Applicability'),
      p('approvalRule', 'Approval rule'),
      p('expectedEvidence', 'Expected evidence'),
    ], emb('pattern', 'approvalRule')),

  node('ReadinessRule', 'Readiness rule', 'A go-live gate Beacon evaluates (Readiness Rules sheet). Failing a Critical rule blocks the environment from moving to Ready.', 1, 'Template',
    ['templateId', 'ruleId'], [
      req('templateId', 'Template ID'),
      req('ruleId', 'Rule ID', 'string', { description: 'e.g. R-001' }),
      p('domain', 'Domain'),
      req('rule', 'Rule', 'string', { indexed: false }),
      en('severity', 'Severity', ['Critical', 'High', 'Medium', 'Low'], { indexed: true }),
      p('passCondition', 'Pass condition'),
      p('ifFailed', 'Action if failed'),
      p('humanAuthority', 'Human authority', 'string', { description: 'Role that can override or sign off, e.g. Implementation lead' }),
    ], emb('rule', 'passCondition')),

  /* ----- level 2: inside an environment ----- */
  node('Location', 'Location', 'A physical clinic site.', 2, 'Environment',
    ['environmentId', 'code'], [envId,
      req('code', 'Location code', 'string', { description: 'e.g. WEST' }),
      req('name', 'Location name'),
      p('address', 'Address'),
      p('practiceId', 'Practice ID'),
      p('placeOfService', 'Place of service code'),
      active,
    ], emb('name', 'address')),

  node('Provider', 'Provider', 'A clinician who sees patients. NPI is mandatory in the EMR.', 2, 'Environment',
    ['environmentId', 'providerId'], [envId,
      req('providerId', 'Provider ID', 'string', { description: 'e.g. P1001' }),
      req('name', 'Provider name'),
      p('credentialType', 'Credential type'),
      req('npi', 'National identifier (NPI)', 'string', { description: '10-digit NPI. Missing NPI blocks the provider and every appointment that references them.' }),
      p('licenseExpiry', 'License expiry', 'date'),
      p('practiceId', 'Practice ID'),
      p('supervisingProviderId', 'Supervising provider ID'),
      p('specialty', 'Specialty', 'string', { description: 'Optional free text, e.g. Behavioral Health.' }),
      p('entityType', 'Entity type', 'string', { description: 'Person or Non-person entity (a lab or nurse resource).' }),
      p('taxonomyCode', 'Taxonomy code'),
      active,
    ], emb('name', 'credentialType')),

  node('AppointmentType', 'Appointment type', 'A visit type with a duration. A duration different from the specialty standard (a Beacon pattern) is a deviation that needs an approved Exception.', 2, 'Environment',
    ['environmentId', 'code'], [envId,
      req('code', 'Appointment type code', 'string', { description: 'e.g. BH_NEW_45' }),
      req('name', 'Name'),
      en('category', 'Category', CATEGORIES, { required: true, indexed: true }),
      req('durationMinutes', 'Duration (minutes)', 'number'),
      en('approvalStatus', 'Approval status', APPROVAL_STATUSES, { default: 'Standard', indexed: true }),
      active,
    ], emb('name', 'category')),

  node('User', 'User', 'A person who will log in to the EMR, with a role. Clinician users link to a Provider.', 2, 'Environment',
    ['environmentId', 'username'], [envId,
      req('username', 'Username'),
      p('fullName', 'Full name'),
      p('email', 'Email'),
      p('jobTitle', 'Job title (practice\'s own)'),
      en('role', 'System role', ROLES, { required: true, indexed: true }),
      p('additionalRoles', 'Additional system roles', 'json'),
      active,
    ], emb('fullName', 'role')),

  node('Patient', 'Patient', 'A migrated patient demographic record (contains PHI; never embedded).', 2, 'Environment',
    ['environmentId', 'patientId'], [envId,
      req('patientId', 'Patient ID', 'string', { description: 'e.g. PT0001' }),
      req('firstName', 'First name', 'string', { indexed: false }),
      p('middleName', 'Middle name', 'string', { indexed: false }),
      req('lastName', 'Last name'),
      req('dateOfBirth', 'Date of birth', 'date', { indexed: false }),
      p('sex', 'Sex'),
      p('addressLine1', 'Address line 1', 'string', { indexed: false }),
      p('city', 'City'),
      p('state', 'State', 'string', { description: 'Two-letter US state code' }),
      p('zip', 'ZIP code'),
      p('phone', 'Phone'),
      p('email', 'Email'),
    ]),

  node('ImportBatch', 'Import batch', 'One bulk load (or dry run) of a file into the EMR, with per-row results. Can be rolled back.', 2, 'Environment',
    ['environmentId', 'batchId'], [envId,
      req('batchId', 'Import batch ID'),
      en('entity', 'Record type loaded', ['practices', 'locations', 'departments', 'providers', 'appointment-types', 'users', 'settings', 'billing-contacts', 'payer-enrollments', 'bank-accounts', 'patients', 'insurance-policies', 'problems', 'allergies', 'medications', 'immunizations', 'lab-results', 'clinical-notes', 'appointments'], { required: true, indexed: true }),
      p('durationMs', 'Processing time (ms)', 'number'),
      p('rowsPerSecond', 'Rows per second', 'number'),
      p('sourceName', 'Source file name'),
      en('status', 'Status', ['Completed', 'Dry run', 'Rolled back'], { indexed: true }),
      p('total', 'Rows in file', 'number'),
      p('loaded', 'Rows loaded', 'number'),
      p('rejected', 'Rows rejected', 'number'),
      p('actor', 'Loaded by'),
      p('loadedAt', 'Loaded at', 'date'),
    ]),

  node('Exception', 'Exception', 'A non-standard request that a human must approve (EMR Exceptions page), raised by a user or by Beacon, e.g. BH_NEW_30 at 30 min vs the 45-min standard, or an Admin role.', 2, 'Environment',
    ['environmentId', 'exceptionId'], [envId,
      req('exceptionId', 'Exception ID'),
      p('kind', 'Kind', 'string', { description: 'e.g. NON_STANDARD_CONFIGURATION' }),
      p('owner', 'Approver role'),
      p('field', 'Field', 'string', { description: 'e.g. durationMinutes' }),
      p('standardValue', 'Standard value', 'json'),
      p('requestedValue', 'Requested value', 'json'),
      p('scope', 'Scope', 'string', { description: 'e.g. EAST' }),
      p('reason', 'Reason'),
      en('status', 'Status', EXCEPTION_STATUSES, { default: 'Pending', indexed: true }),
      p('decidedAt', 'Decided at', 'date'),
      p('decisionComment', 'Decision comment'),
    ], emb('reason', 'decisionComment')),

  node('ScopeFact', 'Scope fact', 'A single agreed fact about the client build (Case Intake / Commercial Handoff), e.g. "Locations in scope = 2", with its source and approval status.', 2, 'Environment',
    ['environmentId', 'factId'], [envId,
      req('factId', 'Fact ID', 'string', { description: 'e.g. C-005' }),
      p('domain', 'Domain', 'string', { description: 'e.g. Organization, Scheduling, Providers' }),
      req('field', 'Field', 'string', { indexed: false }),
      p('value', 'Value'),
      en('status', 'Status', ['Approved', 'Conditional', 'Pending', 'Missing', 'Confirmed'], { indexed: true }),
      p('source', 'Source', 'string', { description: 'e.g. Commercial handoff, Kickoff conversation' }),
    ], emb('field', 'value')),

  node('Question', 'Questionnaire question', 'A discovery question and the client\'s answer (Partial Questionnaire). Gaps and conflicts become Issues.', 2, 'Environment',
    ['environmentId', 'questionId'], [envId,
      req('questionId', 'Question ID', 'string', { description: 'e.g. Q-001' }),
      req('question', 'Question', 'string', { indexed: false }),
      p('response', 'Response'),
      en('status', 'Status', ['Confirmed', 'Partial', 'Unanswered', 'Conflict'], { indexed: true }),
      p('gap', 'Conflict / gap'),
    ], emb('question', 'response')),

  node('Issue', 'Issue', 'Anything that stands between the environment and go-live: an EMR integrity rejection, a Beacon business-rule failure, or a gap/conflict found in documents.', 2, 'Environment',
    ['environmentId', 'issueId'], [envId,
      req('issueId', 'Issue ID', 'string', { description: 'e.g. I-001, or <batchId>:<rowNumber> for import rejections' }),
      req('title', 'Title', 'string', { indexed: false }),
      p('description', 'Description'),
      en('category', 'Category', ['missing_data', 'invalid_value', 'unknown_reference', 'duplicate', 'business_rule', 'policy_deviation', 'document_gap', 'conflict'], { indexed: true }),
      en('detectedBy', 'Detected by', ['emr_integrity', 'beacon_validation', 'document_extraction', 'human'], { indexed: true }),
      en('emrErrorCode', 'EMR error code', EMR_ERROR_CODES),
      en('severity', 'Severity', ['Critical', 'High', 'Medium', 'Low'], { default: 'Medium', indexed: true }),
      en('status', 'Status', ['Open', 'In progress', 'Resolved', 'Accepted risk'], { default: 'Open', indexed: true }),
      p('field', 'Field'),
      p('rowNumber', 'Source row number', 'number'),
      p('resolution', 'Resolution'),
    ], emb('title', 'description')),

  node('Stakeholder', 'Stakeholder', 'A person or role involved in the onboarding, on the client or vendor side (practice owner, credentialing lead, implementation lead, reviewer).', 2, 'Environment',
    ['environmentId', 'name'], [envId,
      req('name', 'Name or role title'),
      p('role', 'Role', 'string', { description: 'e.g. Credentialing lead' }),
      en('side', 'Side', ['client', 'vendor'], { indexed: true }),
      p('email', 'Email'),
    ], emb('name', 'role')),

  /* ----- level 3 ----- */
  node('Department', 'Department', 'A department within a location. Patients and appointments reference it.', 3, 'Location',
    ['environmentId', 'code'], [envId,
      req('code', 'Department code', 'string', { description: 'e.g. GBH-WEST' }),
      req('name', 'Department name'),
      p('specialty', 'Specialty'),
      p('departmentGroup', 'Department group', 'string', { description: 'Segment of the client, e.g. HCH or PCHP.' }),
      p('address', 'Address', 'string', { indexed: false }),
      p('city', 'City'),
      p('state', 'State'),
      p('zip', 'ZIP code'),
      p('phone', 'Phone'),
      active,
    ], emb('name', 'specialty')),

  node('Appointment', 'Appointment', 'A migrated or booked appointment. Duration is a snapshot of its appointment type at booking time.', 3, 'Patient',
    ['environmentId', 'appointmentId'], [envId,
      req('appointmentId', 'Appointment ID', 'string', { description: 'e.g. APPT0001' }),
      req('date', 'Date', 'date'),
      req('time', 'Start time (HH:mm)', 'string', { indexed: false }),
      p('durationMinutes', 'Duration (minutes)', 'number'),
      en('status', 'Status', APPT_STATUSES, { default: 'Scheduled', indexed: true }),
      p('notes', 'Notes'),
    ]),
  /* ----- practice, billing, banking (level 2) ----- */
  node('Practice', 'Practice', 'The legal billing entity (group) with Tax ID and group NPI.', 2, 'Environment',
    ['environmentId', 'practiceId'], [envId,
      req('practiceId', 'Practice ID', 'string', { description: 'e.g. GBH-GROUP' }),
      req('legalName', 'Legal name'),
      p('taxId', 'Tax ID (TIN)'),
      p('groupNpi', 'Group NPI'),
      p('billingAddress', 'Billing address'),
      active,
    ], emb('legalName')),

  node('Setting', 'Setting', 'A workflow or documentation setting (key/value), optionally per location.', 2, 'Environment',
    ['environmentId', 'settingId'], [envId,
      req('settingId', 'Setting ID'),
      en('category', 'Category', ['Workflow', 'Documentation', 'Scheduling', 'Clinical', 'Billing', 'Other'], { required: true, indexed: true }),
      req('name', 'Setting'),
      p('value', 'Value'),
      p('locationCode', 'Location code'),
      active,
    ], emb('name', 'value')),

  node('BillingContact', 'Billing contact', 'Billing, Medicare or Medicaid contact for a location.', 2, 'Environment',
    ['environmentId', 'contactId'], [envId,
      req('contactId', 'Contact ID'),
      p('locationCode', 'Location code'),
      en('contactType', 'Contact type', ['Billing', 'Medicare', 'Medicaid', 'Commercial payer', 'Other'], { required: true, indexed: true }),
      req('name', 'Name'),
      p('phone', 'Phone'),
      p('email', 'Email'),
      active,
    ]),

  node('PayerEnrollment', 'Payer enrollment', 'Enrollment of the group or a provider with a payer, per location.', 2, 'Environment',
    ['environmentId', 'enrollmentId'], [envId,
      req('enrollmentId', 'Enrollment ID'),
      req('payerName', 'Payer name'),
      p('payerId', 'Payer ID'),
      en('payerType', 'Payer type', ['Medicare', 'Medicaid', 'Commercial', 'Other'], { indexed: true }),
      p('locationCode', 'Location code'),
      p('providerId', 'Provider ID (empty = group)'),
      en('status', 'Enrollment status', ['Not started', 'Submitted', 'In progress', 'Approved', 'Denied'], { default: 'Not started', indexed: true }),
      p('effectiveDate', 'Effective date', 'date'),
      en('transactionType', 'Transaction type', ['Claims (EDI)', 'ERA', 'EFT', 'Eligibility', 'Claim status']),
      active,
    ]),

  node('BankAccount', 'Bank account', 'Deposit account for EFT. Only the last 4 digits of the account number are stored.', 2, 'Environment',
    ['environmentId', 'accountId'], [envId,
      req('accountId', 'Account ID'),
      p('practiceId', 'Practice ID'),
      p('locationCode', 'Location code'),
      req('bankName', 'Bank name'),
      p('routingNumber', 'Routing number'),
      p('accountLast4', 'Account number (last 4)'),
      en('accountType', 'Account type', ['Checking', 'Savings']),
      en('eftStatus', 'EFT status', ['Not enrolled', 'Pending', 'Active'], { default: 'Not enrolled', indexed: true }),
      en('remittancePreference', 'Remittance preference', ['ERA', 'Paper']),
      active,
    ]),

  /* ----- Beacon knowledge: crosswalk (level 2) ----- */
  node('CrosswalkEntry', 'Crosswalk entry', 'A mapping from a legacy value (department, location, appointment type, provider name) to the EMR target code, with the confidence and who approved it. Beacon-owned; the EMR never stores it.', 2, 'Environment',
    ['environmentId', 'field', 'legacyValue'], [envId,
      en('field', 'Field', ['department', 'location', 'appointmentType', 'provider'], { required: true, indexed: true }),
      req('legacyValue', 'Legacy value'),
      p('targetCode', 'EMR target code'),
      en('method', 'Match method', ['client_supplied', 'exact', 'rule', 'fuzzy', 'human'], { indexed: true }),
      p('confidence', 'Confidence (0-1)', 'number'),
      en('status', 'Status', ['Proposed', 'Approved', 'Rejected', 'Unmappable'], { default: 'Proposed', indexed: true }),
    ], emb('legacyValue', 'targetCode')),

  /* ----- patient chart (level 3, PHI, never embedded) ----- */
  node('InsurancePolicy', 'Insurance policy', 'A coverage record of a patient.', 3, 'Patient',
    ['environmentId', 'policyId'], [envId,
      req('policyId', 'Policy ID'), req('payerName', 'Payer'), p('planName', 'Plan'), p('memberId', 'Member ID', 'string', { indexed: false }),
      p('groupNumber', 'Group number'), en('priority', 'Priority', ['Primary', 'Secondary', 'Tertiary'], { indexed: true }),
      p('effectiveDate', 'Effective date', 'date'), p('terminationDate', 'Termination date', 'date'),
    ]),
  node('Problem', 'Problem / diagnosis', 'A problem-list or diagnosis entry (ICD-10).', 3, 'Patient',
    ['environmentId', 'problemId'], [envId,
      req('problemId', 'Problem ID'), en('type', 'Type', ['Problem', 'Diagnosis']), p('code', 'ICD-10 code'),
      req('description', 'Description', 'string', { indexed: false }), p('status', 'Status'), p('onsetDate', 'Onset date', 'date'),
    ]),
  node('Allergy', 'Allergy', 'A recorded allergy.', 3, 'Patient',
    ['environmentId', 'allergyId'], [envId,
      req('allergyId', 'Allergy ID'), req('substance', 'Substance'), p('reaction', 'Reaction'), p('severity', 'Severity'),
      p('status', 'Status'), p('recordedDate', 'Recorded date', 'date'),
    ]),
  node('Medication', 'Medication', 'A medication entry (RxNorm when known).', 3, 'Patient',
    ['environmentId', 'medicationId'], [envId,
      req('medicationId', 'Medication ID'), req('name', 'Medication'), p('rxnormCode', 'RxNorm code'), p('dose', 'Dose'),
      p('frequency', 'Frequency'), p('route', 'Route'), p('startDate', 'Start date', 'date'), p('endDate', 'End date', 'date'), p('status', 'Status'),
    ]),
  node('Immunization', 'Immunization', 'An administered vaccine (CVX).', 3, 'Patient',
    ['environmentId', 'immunizationId'], [envId,
      req('immunizationId', 'Immunization ID'), req('vaccine', 'Vaccine'), p('cvxCode', 'CVX code'),
      p('administeredDate', 'Administered date', 'date'), p('lotNumber', 'Lot number'), p('site', 'Site'),
    ]),
  node('LabResult', 'Lab result', 'A lab result (LOINC, value, unit).', 3, 'Patient',
    ['environmentId', 'labResultId'], [envId,
      req('labResultId', 'Lab result ID'), req('testName', 'Test'), p('loincCode', 'LOINC code'), p('value', 'Result value'),
      p('unit', 'Unit'), p('referenceRange', 'Reference range'), p('abnormalFlag', 'Abnormal flag'), p('resultDate', 'Result date', 'date'),
    ]),
  node('ClinicalNote', 'Clinical note', 'A free-text note (PHI; never embedded).', 3, 'Patient',
    ['environmentId', 'noteId'], [envId,
      req('noteId', 'Note ID'), p('noteDate', 'Note date', 'date'), p('noteType', 'Note type'), p('author', 'Author'),
      req('text', 'Note text', 'string', { indexed: false }),
    ]),
];

/* ================= EDGE TYPES ================= */
const contains = (key, label, inverseLabel, from, to, description) =>
  edge(key, label, inverseLabel, from, to, 'one_to_many', description, { containment: true });

const edgeTypes = [
  /* ----- containment (the hierarchy) ----- */
  contains('HAS_ENVIRONMENT', 'has environment', 'environment of', ['Organization'], ['Environment'],
    'An organization has one or more EMR environments (e.g. build, test, live).'),
  contains('HAS_PATTERN', 'has standard pattern', 'pattern of', ['Template'], ['StandardPattern'],
    'Standard patterns that come with a template.'),
  contains('HAS_READINESS_RULE', 'has readiness rule', 'readiness rule of', ['Template'], ['ReadinessRule'],
    'Go-live gates that apply to environments built from the template.'),
  contains('CONTAINS', 'contains', 'belongs to environment', ['Environment'],
    ['Practice', 'Location', 'Provider', 'AppointmentType', 'User', 'Setting', 'BillingContact', 'PayerEnrollment', 'BankAccount', 'CrosswalkEntry', 'Patient', 'ImportBatch', 'Exception', 'ScopeFact', 'Question', 'Issue', 'Stakeholder'],
    'Everything configured, migrated or tracked for one client build.'),
  contains('HAS_DEPARTMENT', 'has department', 'department of', ['Location'], ['Department'],
    'EMR: Department.locationCode.'),
  contains('HAS_APPOINTMENT', 'has appointment', 'appointment for', ['Patient'], ['Appointment'],
    'EMR: Appointment.patientId.'),
  contains('HAS_CHART_RECORD', 'has chart record', 'chart record of', ['Patient'], CHART_TYPES,
    'EMR: <record>.patientId (insurance, problems, allergies, medications, immunizations, labs, notes).'),

  /* ----- EMR references (mirror the EMR foreign keys) ----- */
  edge('APPLIED_TO', 'applied to', 'built from template', ['Template'], ['Environment'], 'one_to_many',
    'Beacon knowledge only (the EMR has no templates): the specialty pack Beacon used to build this environment.'),
  edge('BELONGS_TO_PRACTICE', 'belongs to practice', 'has location', ['Location'], ['Practice'], 'many_to_many',
    'EMR: Location.practiceId.'),
  edge('SUPERVISED_BY', 'supervised by', 'supervises', ['Provider'], ['Provider'], 'many_to_many',
    'EMR: Provider.supervisingProviderId.'),
  edge('BILLS_FOR', 'billing contact for', 'has billing contact', ['BillingContact', 'BankAccount'], ['Location'], 'many_to_many',
    'EMR: locationCode on billing contacts and bank accounts.'),
  edge('ENROLLS', 'enrolls', 'enrolled via', ['PayerEnrollment'], ['Location', 'Provider'], 'many_to_many',
    'EMR: PayerEnrollment.locationCode / providerId (no provider = group-level).'),
  edge('MAPS_TO', 'maps to', 'mapped from legacy value', ['CrosswalkEntry'], ['Location', 'Department', 'Provider', 'AppointmentType'], 'many_to_many',
    'Legacy value to EMR record. Beacon knowledge; used to transform rows before loading.'),
  edge('PRACTICES_AT', 'practices at', 'has provider', ['Provider'], ['Location'], 'many_to_many',
    'EMR: Provider.locationCodes.'),
  edge('OFFERED_AT', 'offered at', 'offers appointment type', ['AppointmentType'], ['Location'], 'many_to_many',
    'EMR: AppointmentType.locationCodes. No edge = offered at every location.'),
  edge('IS_PROVIDER', 'is provider', 'has user account', ['User'], ['Provider'], 'one_to_one',
    'EMR: User.providerId (clinician logins).'),
  edge('REGISTERS', 'registers patient', 'registered in', ['Department'], ['Patient'], 'one_to_many',
    'EMR: Patient.departmentCode (optional in the EMR; Beacon treats a missing one as an Issue).'),
  edge('SEES', 'sees', 'seen by', ['Provider'], ['Appointment'], 'one_to_many',
    'EMR: Appointment.providerId.'),
  edge('HOSTS', 'hosts', 'held in', ['Department'], ['Appointment'], 'one_to_many',
    'EMR: Appointment.departmentCode.'),
  edge('CLASSIFIES', 'classifies', 'is of type', ['AppointmentType'], ['Appointment'], 'one_to_many',
    'EMR: Appointment.appointmentTypeCode.'),
  edge('LOADED', 'loaded', 'loaded by batch', ['ImportBatch'], EMR_RECORD_TYPES, 'one_to_many',
    'EMR: <record>.importBatchId. Rolling a batch back deletes these records.'),

  /* ----- governance: standards, exceptions, approvals ----- */
  edge('HAS_EXCEPTION', 'has exception', 'raised for', CONFIG_TYPES, ['Exception'], 'one_to_many',
    'EMR: Exception.entityType + entityKey. The record whose value deviates from the standard.'),
  edge('DEVIATES_FROM', 'deviated from by', 'deviates from', ['StandardPattern'], ['Exception'], 'one_to_many',
    'Which standard pattern the exception departs from (e.g. P-001 New patient = 45 min).'),
  edge('DECIDED', 'decided', 'decided by', ['Stakeholder'], ['Exception'], 'one_to_many',
    'EMR: Exception.decidedBy. The human approval or rejection.', {
      properties: [en('decision', 'Decision', ['Approved', 'Rejected']), p('decidedAt', 'Decided at', 'date')],
    }),
  edge('JUSTIFIES', 'justifies', 'justified by', ['ScopeFact', 'Question'], ['Exception'], 'many_to_many',
    'The agreed fact or client answer that is the reason for the exception (e.g. kickoff: East uses a shorter assessment).'),

  /* ----- traceability: requirement → configuration ----- */
  edge('INFORMS', 'informs', 'informed by', ['Question'], ['ScopeFact'], 'many_to_many',
    'A questionnaire answer that establishes or changes a scope fact.'),
  edge('SPECIFIES', 'specifies', 'specified by', ['ScopeFact'], CONFIG_TYPES, 'many_to_many',
    'Answers "why is this configured this way?": the scope fact a configuration record implements.'),
  edge('OWNS', 'owns', 'owned by', ['Stakeholder'], ['ScopeFact', 'Question', 'Issue'], 'one_to_many',
    'Who must supply, confirm or fix it.'),

  /* ----- issues, root causes, readiness ----- */
  edge('RAISED', 'raised', 'raised by import', ['ImportBatch'], ['Issue'], 'one_to_many',
    'A rejected import row becomes an Issue (with rowNumber and emrErrorCode).'),
  edge('AFFECTS', 'affects', 'affected by', ['Issue'], [...EMR_RECORD_TYPES, 'ScopeFact', 'Question', 'Environment'], 'many_to_many',
    'The records or facts an issue is about.'),
  edge('CAUSES', 'causes', 'caused by', ['Issue'], ['Issue'], 'one_to_many',
    'Root-cause link: one upstream issue explains many downstream ones (P1006 has no NPI → 25 appointment rows rejected).'),
  edge('FAILS', 'fails', 'failed by', ['Issue'], ['ReadinessRule'], 'many_to_many',
    'The go-live gate this open issue blocks.'),
];

/* ================= GRAPH CONFIG ================= */
const graphConfig = {
  key: 'basic-emr-onboarding',
  name: 'Basic EMR – Clinic Onboarding',
  description: 'Ontology for onboarding a clinic onto the Basic EMR: the EMR\'s own configuration and migrated data, plus the onboarding knowledge around it (scope facts, questionnaire answers, standard patterns, exceptions, issues and readiness rules). Node and property keys match the EMR REST API so graph nodes map 1:1 to EMR records.',
  status: 'draft', // matrix CONFIG_STATUS: draft | active | archived
  nodeTypes,
  edgeTypes,
  prompt: [
    'You are extracting a clinic-onboarding knowledge graph for an EMR implementation.',
    'The EMR has no specialty templates, crosswalks or data-quality rules: those live in Beacon (Template, StandardPattern, CrosswalkEntry).',
    'Use EMR codes exactly as written (location WEST, department GBH-WEST, provider P1001, appointment type BH_NEW_45, patient PT0001); never invent a code.',
    'Every node inside an environment must carry environmentId.',
    'A configuration value that differs from a specialty standard is an Exception linked to the record (HAS_EXCEPTION) and to the StandardPattern (DEVIATES_FROM); do not silently treat it as the standard.',
    'Record missing, conflicting or unconfirmed information as an Issue with AFFECTS edges, rather than guessing a value.',
    'When one problem explains others (a provider without an NPI blocks that provider\'s appointments), add a single upstream Issue and link the downstream Issues with CAUSES.',
    'Patient and Appointment nodes contain PHI: extract only identifiers and fields declared here.',
  ].join('\n'),
  by: 'basic-emr',
  metaData: { emrApi: '/api/schema', version: 1 },
};

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'basic-emr.graph-config.json');
fs.writeFileSync(out, JSON.stringify(graphConfig, null, 2) + '\n');
console.log(`wrote ${out}: ${nodeTypes.length} node types, ${edgeTypes.length} edge types`);
