import {
  Practice, Location, Department, Provider, AppointmentType, User, Setting,
  BillingContact, PayerEnrollment, BankAccount,
  Patient, Appointment, InsurancePolicy, Problem, Allergy, Medication, Immunization, LabResult, ClinicalNote,
  CATEGORIES, ROLES, APPT_STATUSES, CONTACT_TYPES, PAYER_TYPES, ENROLLMENT_STATUSES, ENROLLMENT_TRANSACTION_TYPES, EFT_STATUSES,
  REMITTANCE_PREFS, ACCOUNT_TYPES, SETTING_CATEGORIES, POLICY_PRIORITIES, PROBLEM_TYPES,
} from '../models/index.js';

const f = (name, label, o = {}) => ({ name, label, type: 'string', required: false, aliases: [], ...o });
const active = f('active', 'Active', { type: 'boolean' });
const patientRef = f('patientId', 'Patient ID', { required: true, ref: 'patients', aliases: ['patient_id', 'patient', 'mrn'] });

/**
 * Every record type the EMR stores, described once. This drives:
 *  - the generic REST routes (/api/environments/:envId/<entity>)
 *  - the integrity guardrails (required, format, reference, uniqueness)
 *  - the bulk import field list (+ aliases used for auto-mapping CSV headers)
 *  - delete / rollback protection (dependents)
 *
 * Like a legacy EMR, these are plain storage forms. Nothing here knows about
 * specialties, job titles, crosswalks, payer rules or data quality.
 */
export const ENTITIES = {
  /* ---------------- Practice setup ---------------- */
  practices: {
    model: Practice, entityType: 'practice', key: 'practiceId', label: 'Practices', group: 'configuration',
    searchFields: ['practiceId', 'legalName', 'taxId'],
    fields: [
      f('practiceId', 'Practice ID', { required: true, aliases: ['practice_id', 'group_id', 'practice'] }),
      f('legalName', 'Legal name', { required: true, aliases: ['legal_name', 'practice_name', 'name'] }),
      f('taxId', 'Tax ID (TIN)', { aliases: ['tax_id', 'tin', 'ein'] }),
      f('groupNpi', 'Group NPI', { aliases: ['group_npi', 'npi'] }),
      f('billingAddress', 'Billing address', { aliases: ['billing_address', 'address'] }),
      active,
    ],
    dependents: [
      { entity: 'locations', field: 'practiceId' },
      { entity: 'providers', field: 'practiceId' },
      { entity: 'bank-accounts', field: 'practiceId' },
    ],
  },
  locations: {
    model: Location, entityType: 'location', key: 'code', label: 'Locations', group: 'configuration',
    searchFields: ['code', 'name'],
    fields: [
      f('code', 'Location code', { required: true, aliases: ['location_code', 'location_id'] }),
      f('name', 'Location name', { required: true, aliases: ['location_name', 'location'] }),
      f('address', 'Address'),
      f('practiceId', 'Practice ID', { ref: 'practices', aliases: ['practice_id', 'practice'] }),
      f('placeOfService', 'Place of service code', { aliases: ['place_of_service', 'pos', 'pos_code'] }),
      active,
    ],
    dependents: [
      { entity: 'departments', field: 'locationCode' },
      { entity: 'providers', field: 'locationCodes' },
      { entity: 'appointment-types', field: 'locationCodes' },
      { entity: 'settings', field: 'locationCode' },
      { entity: 'billing-contacts', field: 'locationCode' },
      { entity: 'payer-enrollments', field: 'locationCode' },
      { entity: 'bank-accounts', field: 'locationCode' },
    ],
  },
  departments: {
    model: Department, entityType: 'department', key: 'code', label: 'Departments', group: 'configuration',
    searchFields: ['code', 'name'],
    fields: [
      f('code', 'Department code', { required: true, aliases: ['department', 'department_code', 'dept', 'department_id'] }),
      f('name', 'Department name', { required: true, aliases: ['department_name'] }),
      f('locationCode', 'Location code', { required: true, ref: 'locations', aliases: ['location', 'location_code'] }),
      f('specialty', 'Specialty'),
      f('departmentGroup', 'Department group', { aliases: ['department_group', 'group', 'segment'] }),
      f('address', 'Address', { aliases: ['street', 'address_line_1'] }),
      f('city', 'City'),
      f('state', 'State'),
      f('zip', 'ZIP code', { aliases: ['zip_code', 'postal_code'] }),
      f('phone', 'Phone', { aliases: ['phone_number', 'telephone'] }),
      active,
    ],
    dependents: [
      { entity: 'patients', field: 'departmentCode' },
      { entity: 'appointments', field: 'departmentCode' },
    ],
  },
  providers: {
    model: Provider, entityType: 'provider', key: 'providerId', label: 'Providers', group: 'configuration',
    searchFields: ['providerId', 'name', 'npi'],
    fields: [
      f('providerId', 'Provider ID', { required: true, aliases: ['provider_id', 'provider', 'id'] }),
      f('name', 'Provider name', { required: true, aliases: ['provider_name', 'full_name'] }),
      f('credentialType', 'Credential type', { aliases: ['credential', 'credential_type'] }),
      f('npi', 'National identifier (NPI)', { required: true, aliases: ['national_identifier', 'npi_number', 'npi'] }),
      f('licenseExpiry', 'License expiry', { type: 'date', aliases: ['license_expiry', 'license_expiration'] }),
      f('locationCodes', 'Locations', { type: 'list', ref: 'locations', aliases: ['locations', 'location'] }),
      f('practiceId', 'Practice ID', { ref: 'practices', aliases: ['practice_id', 'practice', 'group'] }),
      f('supervisingProviderId', 'Supervising provider ID', { ref: 'providers', aliases: ['supervising_provider', 'supervised_by', 'supervisor'] }),
      f('specialty', 'Specialty', { aliases: ['provider_specialty'] }),
      f('entityType', 'Entity type', { aliases: ['entity_type'] }),
      f('taxonomyCode', 'Taxonomy code', { aliases: ['taxonomy', 'provider_taxonomy', 'ansi_code'] }),
      active,
    ],
    dependents: [
      { entity: 'appointments', field: 'providerId' },
      { entity: 'users', field: 'providerId' },
      { entity: 'providers', field: 'supervisingProviderId' },
      { entity: 'payer-enrollments', field: 'providerId' },
    ],
  },
  'appointment-types': {
    model: AppointmentType, entityType: 'appointmentType', key: 'code', label: 'Appointment types', group: 'configuration',
    searchFields: ['code', 'name'],
    fields: [
      f('code', 'Appointment type code', { required: true, aliases: ['appointment_type', 'type_code', 'appointment_type_code'] }),
      f('name', 'Name', { required: true, aliases: ['appointment_type_name', 'description'] }),
      f('category', 'Category', { required: true, type: 'enum', values: CATEGORIES }),
      f('durationMinutes', 'Duration (minutes)', { required: true, type: 'int', aliases: ['duration', 'minutes', 'duration_minutes'] }),
      f('locationCodes', 'Allowed locations (empty = all)', { type: 'list', ref: 'locations', aliases: ['locations'] }),
      active,
    ],
    dependents: [{ entity: 'appointments', field: 'appointmentTypeCode' }],
  },
  users: {
    model: User, entityType: 'user', key: 'username', label: 'Authorized users', group: 'configuration',
    searchFields: ['username', 'fullName', 'email', 'jobTitle'],
    fields: [
      f('username', 'Username', { required: true, aliases: ['user', 'login', 'user_name'] }),
      f('fullName', 'Full name', { aliases: ['full_name', 'name'] }),
      f('email', 'Email'),
      f('jobTitle', 'Job title (as the practice calls it)', { aliases: ['job_title', 'title', 'local_title'] }),
      f('role', 'System role', { required: true, type: 'enum', values: ROLES, aliases: ['system_role', 'primary_role'] }),
      f('additionalRoles', 'Additional system roles', { type: 'list', values: ROLES, aliases: ['additional_roles', 'extra_roles'] }),
      f('providerId', 'Linked provider ID', { ref: 'providers', aliases: ['provider_id', 'linked_provider_id', 'linked_provider'] }),
      active,
    ],
    dependents: [],
  },
  settings: {
    model: Setting, entityType: 'setting', key: 'settingId', label: 'Settings', group: 'configuration',
    searchFields: ['settingId', 'name', 'value'],
    fields: [
      f('settingId', 'Setting ID', { required: true, aliases: ['setting_id', 'id'] }),
      f('category', 'Category', { required: true, type: 'enum', values: SETTING_CATEGORIES }),
      f('name', 'Setting', { required: true, aliases: ['setting', 'setting_name'] }),
      f('value', 'Value'),
      f('locationCode', 'Location (empty = all)', { ref: 'locations', aliases: ['location', 'location_code'] }),
      active,
    ],
    dependents: [],
  },

  /* ---------------- Billing & banking ---------------- */
  'billing-contacts': {
    model: BillingContact, entityType: 'billingContact', key: 'contactId', label: 'Billing contacts', group: 'billing',
    searchFields: ['contactId', 'name', 'email'],
    fields: [
      f('contactId', 'Contact ID', { required: true, aliases: ['contact_id', 'id'] }),
      f('locationCode', 'Location code', { ref: 'locations', aliases: ['location', 'location_code'] }),
      f('contactType', 'Contact type', { required: true, type: 'enum', values: CONTACT_TYPES, aliases: ['contact_type', 'type'] }),
      f('name', 'Name', { required: true, aliases: ['contact_name', 'full_name'] }),
      f('phone', 'Phone', { aliases: ['phone_number', 'telephone'] }),
      f('email', 'Email'),
      active,
    ],
    dependents: [],
  },
  'payer-enrollments': {
    model: PayerEnrollment, entityType: 'payerEnrollment', key: 'enrollmentId', label: 'Payer enrollments', group: 'billing',
    searchFields: ['enrollmentId', 'payerName', 'payerId'],
    fields: [
      f('enrollmentId', 'Enrollment ID', { required: true, aliases: ['enrollment_id', 'id'] }),
      f('payerName', 'Payer name', { required: true, aliases: ['payer_name', 'payer'] }),
      f('payerId', 'Payer ID', { aliases: ['payer_id'] }),
      f('payerType', 'Payer type', { type: 'enum', values: PAYER_TYPES, aliases: ['payer_type'] }),
      f('locationCode', 'Location code', { ref: 'locations', aliases: ['location', 'location_code'] }),
      f('providerId', 'Provider ID (empty = group)', { ref: 'providers', aliases: ['provider_id', 'provider'] }),
      f('status', 'Enrollment status', { type: 'enum', values: ENROLLMENT_STATUSES, default: 'Not started', aliases: ['enrollment_status'] }),
      f('effectiveDate', 'Effective date', { type: 'date', aliases: ['effective_date'] }),
      f('transactionType', 'Transaction type', { type: 'enum', values: ENROLLMENT_TRANSACTION_TYPES, aliases: ['transaction_type', 'enrollment_type'] }),
      active,
    ],
    dependents: [],
  },
  'bank-accounts': {
    model: BankAccount, entityType: 'bankAccount', key: 'accountId', label: 'Deposit accounts', group: 'billing',
    searchFields: ['accountId', 'bankName'],
    fields: [
      f('accountId', 'Account ID', { required: true, aliases: ['account_id', 'id'] }),
      f('practiceId', 'Practice ID', { ref: 'practices', aliases: ['practice_id', 'practice'] }),
      f('locationCode', 'Location code', { ref: 'locations', aliases: ['location', 'location_code'] }),
      f('bankName', 'Bank name', { required: true, aliases: ['bank_name', 'bank'] }),
      f('routingNumber', 'Routing number', { aliases: ['routing_number', 'aba', 'routing'] }),
      f('accountLast4', 'Account number (last 4 only)', { aliases: ['account_last4', 'last4', 'account_last_4'] }),
      f('accountType', 'Account type', { type: 'enum', values: ACCOUNT_TYPES, aliases: ['account_type'] }),
      f('eftStatus', 'EFT enrollment status', { type: 'enum', values: EFT_STATUSES, default: 'Not enrolled', aliases: ['eft_status', 'eft'] }),
      f('remittancePreference', 'Remittance preference', { type: 'enum', values: REMITTANCE_PREFS, aliases: ['remittance_preference', 'remittance'] }),
      active,
    ],
    dependents: [],
  },

  /* ---------------- Patients and their records ---------------- */
  patients: {
    model: Patient, entityType: 'patient', key: 'patientId', label: 'Patients', group: 'clinical',
    searchFields: ['patientId', 'firstName', 'lastName', 'phone'],
    fields: [
      f('patientId', 'Patient ID', { required: true, aliases: ['patient_id', 'mrn', 'id', 'patient'] }),
      f('firstName', 'First name', { required: true, aliases: ['first_name', 'given_name', 'firstname'] }),
      f('middleName', 'Middle name', { aliases: ['middle_name', 'middle_initial', 'mi'] }),
      f('lastName', 'Last name', { required: true, aliases: ['last_name', 'family_name', 'surname'] }),
      f('dateOfBirth', 'Date of birth', { required: true, type: 'date', aliases: ['date_of_birth', 'dob', 'birth_date'] }),
      f('sex', 'Sex', { aliases: ['gender'] }),
      f('addressLine1', 'Address line 1', { aliases: ['address_line1', 'address_line_1', 'address', 'street'] }),
      f('addressLine2', 'Address line 2', { aliases: ['address_line2', 'address_line_2'] }),
      f('city', 'City'),
      f('state', 'State'),
      f('zip', 'ZIP code', { aliases: ['zip_code', 'postal_code', 'postcode'] }),
      f('phone', 'Phone', { aliases: ['phone_number', 'telephone'] }),
      f('email', 'Email'),
      f('departmentCode', 'Department code', { ref: 'departments', aliases: ['department', 'dept', 'department_code'] }),
    ],
    dependents: [
      { entity: 'appointments', field: 'patientId' },
      { entity: 'insurance-policies', field: 'patientId' },
      { entity: 'problems', field: 'patientId' },
      { entity: 'allergies', field: 'patientId' },
      { entity: 'medications', field: 'patientId' },
      { entity: 'immunizations', field: 'patientId' },
      { entity: 'lab-results', field: 'patientId' },
      { entity: 'clinical-notes', field: 'patientId' },
    ],
  },
  'insurance-policies': {
    model: InsurancePolicy, entityType: 'insurancePolicy', key: 'policyId', label: 'Insurance policies', group: 'clinical', perPatient: true,
    searchFields: ['policyId', 'patientId', 'payerName', 'memberId'],
    fields: [
      f('policyId', 'Policy ID', { required: true, aliases: ['policy_id', 'id'] }),
      patientRef,
      f('payerName', 'Insurance package (payer)', { required: true, aliases: ['payer', 'payer_name', 'carrier'] }),
      f('planName', 'Plan', { aliases: ['plan', 'plan_name'] }),
      f('memberId', 'Member ID', { aliases: ['member_id', 'subscriber_id'] }),
      f('groupNumber', 'Group number', { aliases: ['group_number', 'group_no', 'group'] }),
      f('priority', 'Priority', { type: 'enum', values: POLICY_PRIORITIES, aliases: ['coverage_order', 'sequence'] }),
      f('effectiveDate', 'Effective date', { type: 'date', aliases: ['effective_date'] }),
      f('terminationDate', 'Termination date', { type: 'date', aliases: ['termination_date', 'end_date'] }),
    ],
    dependents: [],
  },
  problems: {
    model: Problem, entityType: 'problem', key: 'problemId', label: 'Problem list', group: 'clinical', perPatient: true,
    searchFields: ['problemId', 'patientId', 'code', 'description'],
    fields: [
      f('problemId', 'Problem ID', { required: true, aliases: ['problem_id', 'id'] }),
      patientRef,
      f('type', 'Type', { type: 'enum', values: PROBLEM_TYPES, default: 'Problem', aliases: ['kind'] }),
      f('code', 'Code (ICD-10)', { aliases: ['icd10', 'icd_10', 'icd', 'diagnosis_code'] }),
      f('description', 'Description', { required: true, aliases: ['problem', 'diagnosis', 'name'] }),
      f('status', 'Status'),
      f('onsetDate', 'Onset date', { type: 'date', aliases: ['onset_date', 'onset'] }),
    ],
    dependents: [],
  },
  allergies: {
    model: Allergy, entityType: 'allergy', key: 'allergyId', label: 'Allergies', group: 'clinical', perPatient: true,
    searchFields: ['allergyId', 'patientId', 'substance'],
    fields: [
      f('allergyId', 'Allergy ID', { required: true, aliases: ['allergy_id', 'id'] }),
      patientRef,
      f('substance', 'Substance', { required: true, aliases: ['allergen', 'allergy'] }),
      f('reaction', 'Reaction'),
      f('severity', 'Severity'),
      f('status', 'Status'),
      f('recordedDate', 'Recorded date', { type: 'date', aliases: ['recorded_date'] }),
    ],
    dependents: [],
  },
  medications: {
    model: Medication, entityType: 'medication', key: 'medicationId', label: 'Medications', group: 'clinical', perPatient: true,
    searchFields: ['medicationId', 'patientId', 'name', 'rxnormCode'],
    fields: [
      f('medicationId', 'Medication ID', { required: true, aliases: ['medication_id', 'id'] }),
      patientRef,
      f('name', 'Medication', { required: true, aliases: ['medication', 'drug', 'drug_name'] }),
      f('rxnormCode', 'RxNorm code', { aliases: ['rxnorm', 'rxnorm_code', 'rxcui'] }),
      f('dose', 'Dose'),
      f('frequency', 'Frequency'),
      f('route', 'Route'),
      f('startDate', 'Start date', { type: 'date', aliases: ['start_date'] }),
      f('endDate', 'End date', { type: 'date', aliases: ['end_date'] }),
      f('status', 'Status'),
    ],
    dependents: [],
  },
  immunizations: {
    model: Immunization, entityType: 'immunization', key: 'immunizationId', label: 'Immunizations', group: 'clinical', perPatient: true,
    searchFields: ['immunizationId', 'patientId', 'vaccine', 'cvxCode'],
    fields: [
      f('immunizationId', 'Immunization ID', { required: true, aliases: ['immunization_id', 'id'] }),
      patientRef,
      f('vaccine', 'Vaccine', { required: true, aliases: ['vaccine_name'] }),
      f('cvxCode', 'CVX code', { aliases: ['cvx', 'cvx_code'] }),
      f('administeredDate', 'Administered date', { type: 'date', aliases: ['administered_date', 'admin_date', 'date'] }),
      f('lotNumber', 'Lot number', { aliases: ['lot_number', 'lot'] }),
      f('site', 'Site'),
    ],
    dependents: [],
  },
  'lab-results': {
    model: LabResult, entityType: 'labResult', key: 'labResultId', label: 'Results', group: 'clinical', perPatient: true,
    searchFields: ['labResultId', 'patientId', 'testName', 'loincCode'],
    fields: [
      f('labResultId', 'Lab result ID', { required: true, aliases: ['lab_result_id', 'id'] }),
      patientRef,
      f('testName', 'Test', { required: true, aliases: ['test_name', 'test'] }),
      f('loincCode', 'LOINC code', { aliases: ['loinc', 'loinc_code'] }),
      f('value', 'Result value', { aliases: ['result', 'result_value'] }),
      f('unit', 'Unit', { aliases: ['units', 'result_unit'] }),
      f('referenceRange', 'Reference range', { aliases: ['reference_range', 'ref_range'] }),
      f('abnormalFlag', 'Abnormal flag', { aliases: ['abnormal_flag', 'flag'] }),
      f('resultDate', 'Result date', { type: 'date', aliases: ['result_date', 'date'] }),
    ],
    dependents: [],
  },
  'clinical-notes': {
    model: ClinicalNote, entityType: 'clinicalNote', key: 'noteId', label: 'Notes & documents', group: 'clinical', perPatient: true,
    searchFields: ['noteId', 'patientId', 'noteType', 'author'],
    fields: [
      f('noteId', 'Note ID', { required: true, aliases: ['note_id', 'id'] }),
      patientRef,
      f('noteDate', 'Note date', { type: 'date', aliases: ['note_date', 'date'] }),
      f('noteType', 'Note type', { aliases: ['note_type', 'type'] }),
      f('author', 'Author'),
      f('text', 'Note text', { required: true, aliases: ['note', 'note_text', 'body'] }),
    ],
    dependents: [],
  },
  appointments: {
    model: Appointment, entityType: 'appointment', key: 'appointmentId', label: 'Appointments', group: 'clinical',
    searchFields: ['appointmentId', 'patientId', 'providerId'],
    sort: { date: 1, time: 1 },
    fields: [
      f('appointmentId', 'Appointment ID', { required: true, aliases: ['appointment_id', 'appt_id', 'id'] }),
      f('patientId', 'Patient ID', { required: true, ref: 'patients', aliases: ['patient_id', 'patient', 'mrn'] }),
      f('providerId', 'Provider ID', { required: true, ref: 'providers', aliases: ['provider_id', 'provider'] }),
      f('departmentCode', 'Department code', { required: true, ref: 'departments', aliases: ['department', 'dept', 'department_code'] }),
      f('appointmentTypeCode', 'Appointment type code', { required: true, ref: 'appointment-types', aliases: ['appointment_type', 'type', 'visit_type'] }),
      f('date', 'Date', { required: true, type: 'date', aliases: ['appointment_date', 'date'] }),
      f('time', 'Start time (HH:mm)', { required: true, type: 'time', aliases: ['appointment_time', 'start_time', 'time'] }),
      f('durationMinutes', 'Duration (minutes)', { type: 'int', aliases: ['duration', 'minutes', 'duration_minutes'] }),
      f('status', 'Status', { type: 'enum', values: APPT_STATUSES, default: 'Scheduled' }),
      f('notes', 'Notes'),
    ],
    dependents: [],
  },
};

export const getEntity = (name) => ENTITIES[name] || null;

/** Public description of entities/fields (used by the import UI and by Beacon). */
export function describeEntities() {
  return Object.entries(ENTITIES).map(([name, def]) => ({
    entity: name,
    label: def.label,
    group: def.group,
    key: def.key,
    perPatient: !!def.perPatient,
    fields: def.fields.map(({ name: n, label, type, required, values, ref, aliases, default: d }) => ({
      name: n, label, type, required, values, ref, aliases, default: d,
    })),
  }));
}
