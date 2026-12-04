import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const envRef = { type: Schema.Types.ObjectId, ref: 'Environment', required: true, index: true };
const batchRef = { type: Schema.Types.ObjectId, ref: 'ImportBatch', default: null, index: true };
const opts = { timestamps: true };

export const ENV_STATUSES = ['Draft', 'Configuring', 'Migrating', 'Validating', 'Ready', 'Live'];
export const CATEGORIES = ['NEW_PATIENT', 'FOLLOW_UP', 'OTHER'];
export const CONTACT_TYPES = ['Billing', 'Medicare', 'Medicaid', 'Commercial payer', 'Other'];
export const PAYER_TYPES = ['Medicare', 'Medicaid', 'Commercial', 'Other'];
export const ENROLLMENT_TRANSACTION_TYPES = ['Claims (EDI)', 'ERA', 'EFT', 'Eligibility', 'Claim status'];
export const ENROLLMENT_STATUSES = ['Not started', 'Submitted', 'In progress', 'Approved', 'Denied'];
export const EFT_STATUSES = ['Not enrolled', 'Pending', 'Active'];
export const REMITTANCE_PREFS = ['ERA', 'Paper'];
export const ACCOUNT_TYPES = ['Checking', 'Savings'];
export const SETTING_CATEGORIES = ['Workflow', 'Documentation', 'Scheduling', 'Clinical', 'Billing', 'Other'];
export const POLICY_PRIORITIES = ['Primary', 'Secondary', 'Tertiary'];
export const PROBLEM_TYPES = ['Problem', 'Diagnosis'];
export const APPT_STATUSES = ['Scheduled', 'Checked in', 'Completed', 'Cancelled', 'No-show'];
export const APPROVAL_STATUSES = ['Standard', 'Pending approval', 'Approved exception', 'Rejected'];

/* ---------- Environment (one per client) ---------- */
export const Environment = model(
  'Environment',
  new Schema(
    {
      name: { type: String, required: true },
      organization: {
        name: String,
        segment: String,
        specialty: String,
      },
      templateId: { type: String, default: null },
      status: { type: String, enum: ENV_STATUSES, default: 'Draft' },
      targetGoLive: String,
      description: String,
      createdBy: String,
    },
    opts,
  ),
);

/* ---------- Configuration (setup / master data) ---------- */
function configModel(name, fields, key) {
  const schema = new Schema({ environmentId: envRef, importBatchId: batchRef, ...fields, active: { type: Boolean, default: true } }, opts);
  schema.index({ environmentId: 1, [key]: 1 }, { unique: true });
  return model(name, schema);
}

export const Practice = configModel(
  'Practice',
  { practiceId: String, legalName: String, taxId: String, groupNpi: String, billingAddress: String },
  'practiceId',
);

export const Location = configModel(
  'Location',
  { code: String, name: String, address: String, practiceId: String, placeOfService: String },
  'code',
);

export const Department = configModel(
  'Department',
  { code: String, name: String, locationCode: String, specialty: String, departmentGroup: String, address: String, city: String, state: String, zip: String, phone: String },
  'code',
);

export const Provider = configModel(
  'Provider',
  {
    providerId: String,
    name: String,
    credentialType: String,
    npi: String,
    licenseExpiry: String,
    locationCodes: [String],
    practiceId: String,
    supervisingProviderId: String,
    specialty: String,
    entityType: String,
    taxonomyCode: String,
  },
  'providerId',
);

export const AppointmentType = configModel(
  'AppointmentType',
  {
    code: String,
    name: String,
    category: { type: String, enum: CATEGORIES },
    durationMinutes: Number,
    locationCodes: [String],
    approvalStatus: { type: String, enum: APPROVAL_STATUSES, default: 'Standard' },
  },
  'code',
);

export const User = configModel(
  'User',
  {
    username: String, fullName: String, email: String, jobTitle: String,
    role: String, additionalRoles: [String], providerId: String,
  },
  'username',
);

export const Setting = configModel(
  'Setting',
  { settingId: String, category: String, name: String, value: String, locationCode: String },
  'settingId',
);

/* ---------- Billing & banking (stored as entered; completeness is checked upstream) ---------- */
export const BillingContact = configModel(
  'BillingContact',
  { contactId: String, locationCode: String, contactType: String, name: String, phone: String, email: String },
  'contactId',
);

export const PayerEnrollment = configModel(
  'PayerEnrollment',
  {
    enrollmentId: String, payerName: String, payerId: String, payerType: String,
    locationCode: String, providerId: String, status: String, effectiveDate: String,
    transactionType: { type: String, enum: ENROLLMENT_TRANSACTION_TYPES },
  },
  'enrollmentId',
);

export const BankAccount = configModel(
  'BankAccount',
  {
    accountId: String, practiceId: String, locationCode: String, bankName: String, routingNumber: String,
    accountLast4: String, accountType: String, eftStatus: String, remittancePreference: String,
  },
  'accountId',
);

/* ---------- Clinical / operational data (what migration fills) ---------- */
const patientSchema = new Schema(
  {
    environmentId: envRef,
    importBatchId: batchRef,
    patientId: String,
    firstName: String,
    middleName: String,
    lastName: String,
    dateOfBirth: String,
    sex: String,
    state: String,
    phone: String,
    email: String,
    addressLine1: String,
    addressLine2: String,
    city: String,
    zip: String,
    departmentCode: String,
  },
  opts,
);
patientSchema.index({ environmentId: 1, patientId: 1 }, { unique: true });
export const Patient = model('Patient', patientSchema);

const appointmentSchema = new Schema(
  {
    environmentId: envRef,
    importBatchId: batchRef,
    appointmentId: String,
    patientId: String,
    providerId: String,
    departmentCode: String,
    appointmentTypeCode: String,
    date: String,
    time: String,
    durationMinutes: Number,
    status: { type: String, enum: APPT_STATUSES, default: 'Scheduled' },
    notes: String,
  },
  opts,
);
appointmentSchema.index({ environmentId: 1, appointmentId: 1 }, { unique: true });
appointmentSchema.index({ environmentId: 1, date: 1, time: 1 });
export const Appointment = model('Appointment', appointmentSchema);

/* ---------- Patient-owned records: insurance and chart (stored as entered) ---------- */
function patientRecordModel(name, key, fields) {
  const schema = new Schema({ environmentId: envRef, importBatchId: batchRef, [key]: String, patientId: String, ...fields }, opts);
  schema.index({ environmentId: 1, [key]: 1 }, { unique: true });
  schema.index({ environmentId: 1, patientId: 1 });
  return model(name, schema);
}

export const InsurancePolicy = patientRecordModel('InsurancePolicy', 'policyId', {
  payerName: String, planName: String, memberId: String, groupNumber: String,
  priority: String, effectiveDate: String, terminationDate: String,
});
export const Problem = patientRecordModel('Problem', 'problemId', {
  type: String, code: String, description: String, status: String, onsetDate: String,
});
export const Allergy = patientRecordModel('Allergy', 'allergyId', {
  substance: String, reaction: String, severity: String, status: String, recordedDate: String,
});
export const Medication = patientRecordModel('Medication', 'medicationId', {
  name: String, rxnormCode: String, dose: String, frequency: String, route: String,
  startDate: String, endDate: String, status: String,
});
export const Immunization = patientRecordModel('Immunization', 'immunizationId', {
  vaccine: String, cvxCode: String, administeredDate: String, lotNumber: String, site: String,
});
export const LabResult = patientRecordModel('LabResult', 'labResultId', {
  testName: String, loincCode: String, value: String, unit: String, referenceRange: String,
  abnormalFlag: String, resultDate: String,
});
export const ClinicalNote = patientRecordModel('ClinicalNote', 'noteId', {
  noteDate: String, noteType: String, author: String, text: String,
});

/* ---------- Governance / operations ---------- */
export const Exception = model(
  'Exception',
  new Schema(
    {
      environmentId: envRef,
      kind: { type: String, default: 'NON_STANDARD_CONFIGURATION' },
      entityType: String,
      entityKey: String,
      field: String,
      standardValue: Schema.Types.Mixed,
      requestedValue: Schema.Types.Mixed,
      scope: String,
      reason: String,
      owner: String,
      /* Approval workflow: one step per level; currentLevel 0 = no workflow (single decision). */
      currentLevel: { type: Number, default: 0 },
      workflow: [{ _id: false, level: Number, role: String, status: String, decidedBy: String, decidedAt: Date, comment: String }],
      status: { type: String, enum: ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'Superseded'], default: 'Pending' },
      raisedBy: String,
      decidedBy: String,
      decidedAt: Date,
      decisionComment: String,
    },
    opts,
  ),
);

/* ---------- Roles and workflows (per environment) ---------- */
export const Role = model(
  'Role',
  (() => {
    const sc = new Schema(
      {
        environmentId: envRef, name: { type: String, required: true }, description: String,
        isDefault: { type: Boolean, default: false }, permissions: Schema.Types.Mixed,
      },
      opts,
    );
    sc.index({ environmentId: 1, name: 1 }, { unique: true });
    return sc;
  })(),
);

export const Workflow = model(
  'Workflow',
  (() => {
    const sc = new Schema(
      { environmentId: envRef, key: String, name: String, levels: [{ _id: false, level: Number, role: String }], updatedBy: String },
      opts,
    );
    sc.index({ environmentId: 1, key: 1 }, { unique: true });
    return sc;
  })(),
);

export const ImportBatch = model(
  'ImportBatch',
  new Schema(
    {
      environmentId: envRef,
      entity: String,
      sourceName: String,
      dryRun: Boolean,
      actor: String,
      status: { type: String, enum: ['Completed', 'Dry run', 'Rolled back'] },
      summary: { total: Number, loaded: Number, rejected: Number },
      stats: { durationMs: Number, rowsPerSecond: Number, errorsByCode: Schema.Types.Mixed },
      results: [
        new Schema(
          {
            rowNumber: Number,
            key: String,
            status: { type: String, enum: ['loaded', 'rejected', 'ok'] },
            errors: [{ _id: false, field: String, code: String, message: String }],
          },
          { _id: false, suppressReservedKeysWarning: true },
        ),
      ],
      rolledBackAt: Date,
      rolledBackBy: String,
    },
    opts,
  ),
);

export const AuditLog = model(
  'AuditLog',
  new Schema({
    environmentId: { type: Schema.Types.ObjectId, ref: 'Environment', default: null, index: true },
    actor: String,
    action: String,
    entityType: String,
    entityKey: String,
    before: Schema.Types.Mixed,
    after: Schema.Types.Mixed,
    at: { type: Date, default: Date.now, index: true },
  }),
);

export const Webhook = model(
  'Webhook',
  new Schema(
    {
      url: { type: String, required: true },
      events: { type: [String], default: ['*'] },
      environmentId: { type: Schema.Types.ObjectId, ref: 'Environment', default: null },
      active: { type: Boolean, default: true },
      lastDelivery: { at: Date, status: Number, error: String, event: String },
    },
    opts,
  ),
);
