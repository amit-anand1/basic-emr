/**
 * UI description of each record type: table columns and form fields.
 * (The backend has its own definition in backend/src/services/registry.js —
 * that one is the source of truth for integrity checks.)
 */
export const CATEGORIES = ['NEW_PATIENT', 'FOLLOW_UP', 'OTHER'];
export const ROLES = ['Admin', 'Clinician', 'Clinical supervisor', 'Office manager', 'Scheduler', 'Billing user', 'Front desk'];
export const SPECIALTIES = ['Behavioral Health', 'OBGYN', 'Orthopedics', 'Pediatrics', 'Primary Care', 'Internal Medicine'];
export const SPECIALTY_INFO = {
  'Behavioral Health': 'Therapy and psychiatry visits',
  OBGYN: 'Prenatal, gynecology and women\'s health',
  Orthopedics: 'Musculoskeletal care and procedures',
  Pediatrics: 'Well-child and acute care for kids',
  'Primary Care': 'General adult and family medicine',
  'Internal Medicine': 'Adult medicine and chronic disease care',
};
const CONTACT_TYPES = ['Billing', 'Medicare', 'Medicaid', 'Commercial payer', 'Other'];
const PAYER_TYPES = ['Medicare', 'Medicaid', 'Commercial', 'Other'];
const ENROLLMENT_TRANSACTION_TYPES = ['Claims (EDI)', 'ERA', 'EFT', 'Eligibility', 'Claim status'];
const ENROLLMENT_STATUSES = ['Not started', 'Submitted', 'In progress', 'Approved', 'Denied'];
const EFT_STATUSES = ['Not enrolled', 'Pending', 'Active'];
const SETTING_CATEGORIES = ['Workflow', 'Documentation', 'Scheduling', 'Clinical', 'Billing', 'Other'];
export const APPT_STATUSES = ['Scheduled', 'Checked in', 'Completed', 'Cancelled', 'No-show'];

/** How a record of each type is shown inside a dropdown. */
export const OPTION_LABEL = {
  practices: (r) => `${r.practiceId} – ${r.legalName}`,
  locations: (r) => `${r.code} – ${r.name}`,
  departments: (r) => `${r.code} – ${r.name}`,
  providers: (r) => `${r.providerId} – ${r.name}`,
  'appointment-types': (r) => `${r.code} – ${r.name} (${r.durationMinutes} min)`,
  patients: (r) => `${r.patientId} – ${r.firstName} ${r.lastName}`,
};
export const OPTION_VALUE = {
  practices: 'practiceId', locations: 'code', departments: 'code', providers: 'providerId', 'appointment-types': 'code', patients: 'patientId',
};

const active = { name: 'active', label: 'Active', type: 'checkbox', default: true };
const patientField = { name: 'patientId', label: 'Patient', type: 'select', source: 'patients', required: true };

export const ENTITY_UI = {
  practices: {
    label: 'Practices', singular: 'practice', key: 'practiceId',
    help: 'The legal billing entity (group). Holds the Tax ID and group NPI. Locations and providers can be linked to a practice.',
    columns: [['practiceId', 'Practice ID'], ['legalName', 'Legal name'], ['taxId', 'Tax ID'], ['groupNpi', 'Group NPI'], ['billingAddress', 'Billing address'], ['active', 'Active']],
    fields: [
      { name: 'practiceId', label: 'Practice ID', required: true, placeholder: 'GBH-GROUP' },
      { name: 'legalName', label: 'Legal name', required: true },
      { name: 'taxId', label: 'Tax ID (TIN)', placeholder: '84-1234567' },
      { name: 'groupNpi', label: 'Group NPI' },
      { name: 'billingAddress', label: 'Billing address', type: 'textarea' },
      active,
    ],
  },
  locations: {
    label: 'Locations', singular: 'location', key: 'code',
    help: 'Service locations of the practice. Departments and providers are attached to locations.',
    columns: [['code', 'Code'], ['name', 'Name'], ['address', 'Address'], ['practiceId', 'Practice'], ['placeOfService', 'POS'], ['active', 'Active']],
    fields: [
      { name: 'code', label: 'Location code', required: true, placeholder: 'WEST' },
      { name: 'name', label: 'Location name', required: true, placeholder: 'West' },
      { name: 'address', label: 'Address' },
      { name: 'practiceId', label: 'Practice', type: 'select', source: 'practices' },
      { name: 'placeOfService', label: 'Place of service code', placeholder: '11' },
      { name: 'active', label: 'Active', type: 'checkbox', default: true },
    ],
  },
  departments: {
    label: 'Departments', singular: 'department', key: 'code',
    help: 'Departments belong to a location. Patients and appointments reference department codes.',
    columns: [['code', 'Code'], ['name', 'Name'], ['locationCode', 'Location'], ['departmentGroup', 'Group'], ['city', 'City'], ['specialty', 'Specialty'], ['active', 'Active']],
    fields: [
      { name: 'code', label: 'Department code', required: true, placeholder: 'GBH-WEST' },
      { name: 'name', label: 'Department name', required: true },
      { name: 'locationCode', label: 'Location', type: 'select', source: 'locations', required: true },
      { name: 'specialty', label: 'Specialty' },
      { name: 'departmentGroup', label: 'Department group', placeholder: 'e.g. HCH' },
      { name: 'address', label: 'Address' },
      { name: 'city', label: 'City' },
      { name: 'state', label: 'State' },
      { name: 'zip', label: 'ZIP code' },
      { name: 'phone', label: 'Phone' },
      { name: 'active', label: 'Active', type: 'checkbox', default: true },
    ],
  },
  providers: {
    label: 'Providers', singular: 'provider', key: 'providerId',
    help: 'Clinicians who see patients. Appointments reference provider IDs. Specialty is free text.',
    columns: [
      ['providerId', 'Provider ID'], ['name', 'Name'], ['credentialType', 'Credential'], ['npi', 'NPI'],
      ['specialty', 'Specialty'], ['licenseExpiry', 'License expiry'], ['locationCodes', 'Locations'], ['supervisingProviderId', 'Supervisor'], ['active', 'Active'],
    ],
    fields: [
      { name: 'providerId', label: 'Provider ID', required: true, placeholder: 'P1001' },
      { name: 'name', label: 'Provider name', required: true },
      { name: 'credentialType', label: 'Credential type', placeholder: 'Clinician' },
      { name: 'specialty', label: 'Specialty', placeholder: 'Behavioral Health' },
      { name: 'npi', label: 'National identifier (NPI)', required: true },
      { name: 'entityType', label: 'Entity type', placeholder: 'Person' },
      { name: 'taxonomyCode', label: 'Taxonomy code', placeholder: '207R00000X' },
      { name: 'licenseExpiry', label: 'License expiry', type: 'date' },
      { name: 'locationCodes', label: 'Locations', type: 'multiselect', source: 'locations' },
      { name: 'practiceId', label: 'Practice', type: 'select', source: 'practices' },
      { name: 'supervisingProviderId', label: 'Supervising provider', type: 'select', source: 'providers' },
      { name: 'active', label: 'Active', type: 'checkbox', default: true },
    ],
  },
  'appointment-types': {
    label: 'Appointment types', singular: 'appointment type', key: 'code',
    help: 'Visit reasons and their durations; category says new or existing patient. To request a non-standard type, enter a reason: it goes to the Exceptions page for approval.',
    columns: [
      ['code', 'Code'], ['name', 'Name'], ['category', 'Category'], ['durationMinutes', 'Minutes'],
      ['locationCodes', 'Locations'], ['approvalStatus', 'Approval'], ['active', 'Active'],
    ],
    fields: [
      { name: 'code', label: 'Code', required: true, placeholder: 'BH_NEW_45' },
      { name: 'name', label: 'Name', required: true },
      { name: 'category', label: 'Category', type: 'select', options: CATEGORIES, required: true },
      { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number', required: true },
      { name: 'locationCodes', label: 'Allowed locations (none = all)', type: 'multiselect', source: 'locations' },
      { name: 'standardDurationMinutes', label: 'Standard duration it replaces (if an exception)', type: 'number', transient: true },
      { name: 'exceptionReason', label: 'Exception reason (leave empty for a standard type)', type: 'textarea', transient: true },
      { name: 'active', label: 'Active', type: 'checkbox', default: true },
    ],
  },
  users: {
    label: 'Authorized users', singular: 'authorized user', key: 'username',
    help: 'People authorized to log in. Permissions are set per user through the EMR\'s fixed system roles; the practice\'s own job title is kept for reference.',
    columns: [
      ['username', 'Username'], ['fullName', 'Full name'], ['jobTitle', 'Job title'], ['role', 'System role'],
      ['additionalRoles', 'Additional roles'], ['providerId', 'Provider'], ['active', 'Active'],
    ],
    fields: [
      { name: 'username', label: 'Username', required: true },
      { name: 'fullName', label: 'Full name' },
      { name: 'email', label: 'Email' },
      { name: 'jobTitle', label: 'Job title (practice\'s own)' },
      { name: 'role', label: 'System role', type: 'select', options: ROLES, required: true },
      { name: 'additionalRoles', label: 'Additional system roles', type: 'multiselect', options: ROLES },
      { name: 'providerId', label: 'Linked provider (clinicians)', type: 'select', source: 'providers' },
      { name: 'active', label: 'Active', type: 'checkbox', default: true },
    ],
  },
  settings: {
    label: 'Settings', singular: 'setting', key: 'settingId',
    help: 'Free-form workflow and documentation settings (e.g. default note template, check-in steps). Stored as entered.',
    columns: [['settingId', 'ID'], ['category', 'Category'], ['name', 'Setting'], ['value', 'Value'], ['locationCode', 'Location'], ['active', 'Active']],
    fields: [
      { name: 'settingId', label: 'Setting ID', required: true, placeholder: 'DOC-NOTE-TEMPLATE' },
      { name: 'category', label: 'Category', type: 'select', options: SETTING_CATEGORIES, required: true },
      { name: 'name', label: 'Setting', required: true },
      { name: 'value', label: 'Value', type: 'textarea' },
      { name: 'locationCode', label: 'Location (none = all)', type: 'select', source: 'locations' },
      active,
    ],
  },
  'billing-contacts': {
    label: 'Billing contacts', singular: 'billing contact', key: 'contactId',
    help: 'Billing, Medicare and Medicaid contacts per location.',
    columns: [['contactId', 'ID'], ['locationCode', 'Location'], ['contactType', 'Type'], ['name', 'Name'], ['phone', 'Phone'], ['email', 'Email'], ['active', 'Active']],
    fields: [
      { name: 'contactId', label: 'Contact ID', required: true },
      { name: 'locationCode', label: 'Location', type: 'select', source: 'locations' },
      { name: 'contactType', label: 'Contact type', type: 'select', options: CONTACT_TYPES, required: true },
      { name: 'name', label: 'Name', required: true },
      { name: 'phone', label: 'Phone' },
      { name: 'email', label: 'Email' },
      active,
    ],
  },
  'payer-enrollments': {
    label: 'Payer enrollments', singular: 'payer enrollment', key: 'enrollmentId',
    help: 'Enrollment of the group or a provider with each payer, per location and transaction type (claims, ERA, EFT, eligibility, claim status).',
    columns: [
      ['enrollmentId', 'ID'], ['payerName', 'Payer'], ['payerType', 'Type'], ['locationCode', 'Location'],
      ['providerId', 'Provider'], ['transactionType', 'Transaction'], ['status', 'Status'], ['effectiveDate', 'Effective'], ['active', 'Active'],
    ],
    fields: [
      { name: 'enrollmentId', label: 'Enrollment ID', required: true },
      { name: 'payerName', label: 'Payer name', required: true },
      { name: 'payerId', label: 'Payer ID' },
      { name: 'payerType', label: 'Payer type', type: 'select', options: PAYER_TYPES },
      { name: 'locationCode', label: 'Location', type: 'select', source: 'locations' },
      { name: 'providerId', label: 'Provider (none = group)', type: 'select', source: 'providers' },
      { name: 'transactionType', label: 'Transaction type', type: 'select', options: ENROLLMENT_TRANSACTION_TYPES },
      { name: 'status', label: 'Status', type: 'select', options: ENROLLMENT_STATUSES, default: 'Not started' },
      { name: 'effectiveDate', label: 'Effective date', type: 'date' },
      active,
    ],
  },
  'bank-accounts': {
    label: 'Deposit accounts', singular: 'deposit account', key: 'accountId',
    help: 'Deposit accounts (EFT / ERA): payer remittance is routed here, with the remittance preference. Only the last 4 digits of the account number are stored.',
    columns: [
      ['accountId', 'ID'], ['practiceId', 'Practice'], ['locationCode', 'Location'], ['bankName', 'Bank'], ['routingNumber', 'Routing'],
      ['accountLast4', 'Acct (last 4)'], ['eftStatus', 'EFT'], ['remittancePreference', 'Remittance'], ['active', 'Active'],
    ],
    fields: [
      { name: 'accountId', label: 'Account ID', required: true },
      { name: 'practiceId', label: 'Practice', type: 'select', source: 'practices' },
      { name: 'locationCode', label: 'Location', type: 'select', source: 'locations' },
      { name: 'bankName', label: 'Bank name', required: true },
      { name: 'routingNumber', label: 'Routing number' },
      { name: 'accountLast4', label: 'Account number — last 4 digits only', placeholder: '1234' },
      { name: 'accountType', label: 'Account type', type: 'select', options: ['Checking', 'Savings'] },
      { name: 'eftStatus', label: 'EFT enrollment status', type: 'select', options: EFT_STATUSES, default: 'Not enrolled' },
      { name: 'remittancePreference', label: 'Remittance preference', type: 'select', options: ['ERA', 'Paper'] },
      active,
    ],
  },
  'insurance-policies': {
    label: 'Insurance', singular: 'insurance policy', key: 'policyId',
    help: 'Insurance packages on the patient, in Primary / Secondary / Tertiary order.',
    columns: [
      ['policyId', 'Policy ID'], ['patientId', 'Patient'], ['priority', 'Priority'], ['payerName', 'Insurance package'], ['planName', 'Plan'],
      ['memberId', 'Member ID'], ['effectiveDate', 'Effective'], ['terminationDate', 'Terminated'],
    ],
    fields: [
      { name: 'policyId', label: 'Policy ID', required: true },
      patientField,
      { name: 'priority', label: 'Priority', type: 'select', options: ['Primary', 'Secondary', 'Tertiary'] },
      { name: 'payerName', label: 'Insurance package (payer)', required: true },
      { name: 'planName', label: 'Plan' },
      { name: 'memberId', label: 'Member ID' },
      { name: 'groupNumber', label: 'Group number' },
      { name: 'effectiveDate', label: 'Effective date', type: 'date' },
      { name: 'terminationDate', label: 'Termination date', type: 'date' },
    ],
  },
  problems: {
    label: 'Problem list', singular: 'problem', key: 'problemId',
    columns: [['problemId', 'ID'], ['patientId', 'Patient'], ['type', 'Type'], ['code', 'ICD-10'], ['description', 'Description'], ['status', 'Status'], ['onsetDate', 'Onset']],
    fields: [
      { name: 'problemId', label: 'Problem ID', required: true },
      patientField,
      { name: 'type', label: 'Type', type: 'select', options: ['Problem', 'Diagnosis'], default: 'Problem' },
      { name: 'code', label: 'ICD-10 code' },
      { name: 'description', label: 'Description', required: true },
      { name: 'status', label: 'Status' },
      { name: 'onsetDate', label: 'Onset date', type: 'date' },
    ],
  },
  allergies: {
    label: 'Allergies', singular: 'allergy', key: 'allergyId',
    columns: [['allergyId', 'ID'], ['patientId', 'Patient'], ['substance', 'Substance'], ['reaction', 'Reaction'], ['severity', 'Severity'], ['status', 'Status']],
    fields: [
      { name: 'allergyId', label: 'Allergy ID', required: true },
      patientField,
      { name: 'substance', label: 'Substance', required: true },
      { name: 'reaction', label: 'Reaction' },
      { name: 'severity', label: 'Severity' },
      { name: 'status', label: 'Status' },
      { name: 'recordedDate', label: 'Recorded date', type: 'date' },
    ],
  },
  medications: {
    label: 'Medications', singular: 'medication', key: 'medicationId',
    columns: [['medicationId', 'ID'], ['patientId', 'Patient'], ['name', 'Medication'], ['rxnormCode', 'RxNorm'], ['dose', 'Dose'], ['frequency', 'Frequency'], ['status', 'Status']],
    fields: [
      { name: 'medicationId', label: 'Medication ID', required: true },
      patientField,
      { name: 'name', label: 'Medication', required: true },
      { name: 'rxnormCode', label: 'RxNorm code' },
      { name: 'dose', label: 'Dose' },
      { name: 'frequency', label: 'Frequency' },
      { name: 'route', label: 'Route' },
      { name: 'startDate', label: 'Start date', type: 'date' },
      { name: 'endDate', label: 'End date', type: 'date' },
      { name: 'status', label: 'Status' },
    ],
  },
  immunizations: {
    label: 'Immunizations', singular: 'immunization', key: 'immunizationId',
    columns: [['immunizationId', 'ID'], ['patientId', 'Patient'], ['vaccine', 'Vaccine'], ['cvxCode', 'CVX'], ['administeredDate', 'Given'], ['lotNumber', 'Lot']],
    fields: [
      { name: 'immunizationId', label: 'Immunization ID', required: true },
      patientField,
      { name: 'vaccine', label: 'Vaccine', required: true },
      { name: 'cvxCode', label: 'CVX code' },
      { name: 'administeredDate', label: 'Administered date', type: 'date' },
      { name: 'lotNumber', label: 'Lot number' },
      { name: 'site', label: 'Site' },
    ],
  },
  'lab-results': {
    label: 'Results', singular: 'lab result', key: 'labResultId',
    columns: [['labResultId', 'ID'], ['patientId', 'Patient'], ['testName', 'Test'], ['loincCode', 'LOINC'], ['value', 'Value'], ['unit', 'Unit'], ['abnormalFlag', 'Flag'], ['resultDate', 'Date']],
    fields: [
      { name: 'labResultId', label: 'Lab result ID', required: true },
      patientField,
      { name: 'testName', label: 'Test', required: true },
      { name: 'loincCode', label: 'LOINC code' },
      { name: 'value', label: 'Result value' },
      { name: 'unit', label: 'Unit' },
      { name: 'referenceRange', label: 'Reference range' },
      { name: 'abnormalFlag', label: 'Abnormal flag' },
      { name: 'resultDate', label: 'Result date', type: 'date' },
    ],
  },
  'clinical-notes': {
    label: 'Notes & documents', singular: 'note', key: 'noteId',
    help: 'Note type is free text, e.g. consult note, lab report, referral letter.',
    columns: [['noteId', 'ID'], ['patientId', 'Patient'], ['noteDate', 'Date'], ['noteType', 'Type'], ['author', 'Author'], ['text', 'Note']],
    fields: [
      { name: 'noteId', label: 'Note ID', required: true },
      patientField,
      { name: 'noteDate', label: 'Note date', type: 'date' },
      { name: 'noteType', label: 'Note type' },
      { name: 'author', label: 'Author' },
      { name: 'text', label: 'Note text', type: 'textarea', required: true },
    ],
  },
  patients: {
    label: 'Patients', singular: 'patient', key: 'patientId',
    columns: [
      ['patientId', 'Patient ID'], ['lastName', 'Last name'], ['firstName', 'First name'], ['dateOfBirth', 'Date of birth'],
      ['city', 'City'], ['state', 'State'], ['zip', 'ZIP'], ['departmentCode', 'Department'], ['phone', 'Phone'],
    ],
    fields: [
      { name: 'patientId', label: 'Patient ID', required: true, placeholder: 'PT0001' },
      { name: 'firstName', label: 'First name', required: true },
      { name: 'middleName', label: 'Middle name' },
      { name: 'lastName', label: 'Last name', required: true },
      { name: 'dateOfBirth', label: 'Date of birth', type: 'date', required: true },
      { name: 'sex', label: 'Sex' },
      { name: 'addressLine1', label: 'Address line 1' },
      { name: 'addressLine2', label: 'Address line 2' },
      { name: 'city', label: 'City' },
      { name: 'state', label: 'State' },
      { name: 'zip', label: 'ZIP code' },
      { name: 'phone', label: 'Phone' },
      { name: 'email', label: 'Email' },
      { name: 'departmentCode', label: 'Department', type: 'select', source: 'departments' },
    ],
  },
  appointments: {
    label: 'Appointments', singular: 'appointment', key: 'appointmentId',
    columns: [
      ['appointmentId', 'ID'], ['date', 'Date'], ['time', 'Time'], ['patientId', 'Patient'], ['providerId', 'Provider'],
      ['departmentCode', 'Department'], ['appointmentTypeCode', 'Type'], ['durationMinutes', 'Min'], ['status', 'Status'],
    ],
    fields: [
      { name: 'appointmentId', label: 'Appointment ID', required: true, placeholder: 'APPT0500' },
      { name: 'patientId', label: 'Patient', type: 'select', source: 'patients', required: true },
      { name: 'providerId', label: 'Provider', type: 'select', source: 'providers', required: true },
      { name: 'departmentCode', label: 'Department', type: 'select', source: 'departments', required: true },
      { name: 'appointmentTypeCode', label: 'Appointment type', type: 'select', source: 'appointment-types', required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'time', label: 'Start time', type: 'time', required: true },
      { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number' },
      { name: 'status', label: 'Status', type: 'select', options: APPT_STATUSES, default: 'Scheduled' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
};

export function formatCell(value) {
  if (Array.isArray(value)) return value.join(', ');
  if (value === true) return '✓';
  if (value === false) return '—';
  if (value === undefined || value === null || value === '') return '';
  return String(value);
}
