# Entering the EMR ontology in Beacon Studio (Knowledge Caps → EMR Ontology)

Source: basic-emr.graph-config.json (18 node types, 26 edge types). Values below are exactly what to type.

## Rules for this form

1. **Enter node types in the order below.** The Parent dropdown only lists node types that already exist, so parents (lower levels) come first.
2. **Inside each node: add the Properties first, then pick the ID properties.** The ID properties dropdown lists the node's own properties. Select them in the order shown, because order matters.
3. **Required / Indexed** are the two toggles on each property row. Turn on only what is marked Yes.
4. **Enum values** (and default values) are usually under the small ⌄ arrow next to the property's bin icon. If the type list has no Enum or JSON, use String.
5. **Embedding:** turn on "Enable semantic search embedding" only where marked. If it asks for source properties, use the ones listed.
6. **Edges come after all 18 nodes,** because From/To lists node types. Replace "Any type" with the listed types.
7. Click **Save** after every few node types. Keep the status as Draft until it is complete.

---
## Part 1: Node types

### N1. Organization
- **Key:** `Organization` · **Label:** Organization
- **Level:** 0 · **Parent:** — none —
- **Description:** The client practice being onboarded (e.g. Greenfield Behavioral Health Group).
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `name` | String | Organization name | Yes | Yes |  |
| `segment` | String | Practice segment |  |  |  |
| `specialty` | String | Specialty |  |  |  |

- **ID properties (in this order):** `name`
- **Embedding:** ON (source: name, specialty)

### N2. Template
- **Key:** `Template` · **Label:** Specialty template
- **Level:** 0 · **Parent:** — none —
- **Description:** A standard onboarding pattern pack for a specialty and segment (EMR templates such as bh-small-group). Holds the standards that deviations are measured against.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `templateId` | String | Template ID | Yes | Yes |  |
| `name` | String | Template name |  |  |  |
| `specialty` | String | Specialty |  |  |  |
| `segment` | String | Segment |  |  |  |
| `standards` | JSON (if missing: String) | Standards |  |  |  |

- **ID properties (in this order):** `templateId`
- **Embedding:** ON (source: name, specialty)

### N3. Environment
- **Key:** `Environment` · **Label:** EMR environment
- **Level:** 1 · **Parent:** Organization (key `Organization`)
- **Description:** One client build inside the EMR. Everything configured or migrated for the client lives inside it.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `name` | String | Environment name | Yes | Yes |  |
| `status` | Enum (if missing: String) | Lifecycle status |  | Yes | Draft, Configuring, Migrating, Validating, Ready, Live · default: Draft |
| `targetGoLive` | Date | Target go-live |  |  |  |
| `description` | String | Description |  |  |  |

- **ID properties (in this order):** `environmentId`
- **Embedding:** OFF

### N4. StandardPattern
- **Key:** `StandardPattern` · **Label:** Standard pattern
- **Level:** 1 · **Parent:** Specialty template (key `Template`)
- **Description:** A reusable delivery rule from past onboardings (Knowledge Patterns sheet), e.g. "New patient consultation = 45 minutes; any change needs reviewer approval".
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `templateId` | String | Template ID | Yes | Yes |  |
| `patternId` | String | Pattern ID | Yes | Yes |  |
| `area` | String | Area |  |  |  |
| `pattern` | String | Standard pattern | Yes |  |  |
| `applicability` | String | Applicability |  |  |  |
| `approvalRule` | String | Approval rule |  |  |  |
| `expectedEvidence` | String | Expected evidence |  |  |  |

- **ID properties (in this order):** `templateId` → `patternId`
- **Embedding:** ON (source: pattern, approvalRule)

### N5. ReadinessRule
- **Key:** `ReadinessRule` · **Label:** Readiness rule
- **Level:** 1 · **Parent:** Specialty template (key `Template`)
- **Description:** A go-live gate Beacon evaluates (Readiness Rules sheet). Failing a Critical rule blocks the environment from moving to Ready.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `templateId` | String | Template ID | Yes | Yes |  |
| `ruleId` | String | Rule ID | Yes | Yes |  |
| `domain` | String | Domain |  |  |  |
| `rule` | String | Rule | Yes |  |  |
| `severity` | Enum (if missing: String) | Severity |  | Yes | Critical, High, Medium, Low |
| `passCondition` | String | Pass condition |  |  |  |
| `ifFailed` | String | Action if failed |  |  |  |
| `humanAuthority` | String | Human authority |  |  |  |

- **ID properties (in this order):** `templateId` → `ruleId`
- **Embedding:** ON (source: rule, passCondition)

### N6. Location
- **Key:** `Location` · **Label:** Location
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A physical clinic site.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `code` | String | Location code | Yes | Yes |  |
| `name` | String | Location name | Yes | Yes |  |
| `address` | String | Address |  |  |  |
| `active` | Boolean | Active |  |  | default: True |

- **ID properties (in this order):** `environmentId` → `code`
- **Embedding:** ON (source: name, address)

### N7. Provider
- **Key:** `Provider` · **Label:** Provider
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A clinician who sees patients. NPI is mandatory in the EMR.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `providerId` | String | Provider ID | Yes | Yes |  |
| `name` | String | Provider name | Yes | Yes |  |
| `credentialType` | String | Credential type |  |  |  |
| `npi` | String | National identifier (NPI) | Yes | Yes |  |
| `licenseExpiry` | Date | License expiry |  |  |  |
| `active` | Boolean | Active |  |  | default: True |

- **ID properties (in this order):** `environmentId` → `providerId`
- **Embedding:** ON (source: name, credentialType)

### N8. AppointmentType
- **Key:** `AppointmentType` · **Label:** Appointment type
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A visit type with a duration. A duration different from the template standard for its category is a deviation that needs an approved Exception.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `code` | String | Appointment type code | Yes | Yes |  |
| `name` | String | Name | Yes | Yes |  |
| `category` | Enum (if missing: String) | Category | Yes | Yes | NEW_PATIENT, FOLLOW_UP, OTHER |
| `durationMinutes` | Number | Duration (minutes) | Yes | Yes |  |
| `approvalStatus` | Enum (if missing: String) | Approval status |  | Yes | Standard, Pending approval, Approved exception, Rejected · default: Standard |
| `fromTemplate` | Boolean | Created from template |  |  | default: False |
| `active` | Boolean | Active |  |  | default: True |

- **ID properties (in this order):** `environmentId` → `code`
- **Embedding:** ON (source: name, category)

### N9. User
- **Key:** `User` · **Label:** User
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A person who will log in to the EMR, with a role. Clinician users link to a Provider.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `username` | String | Username | Yes | Yes |  |
| `fullName` | String | Full name |  |  |  |
| `email` | String | Email |  |  |  |
| `role` | Enum (if missing: String) | Role | Yes | Yes | Admin, Clinician, Scheduler, Billing user, Front desk |
| `active` | Boolean | Active |  |  | default: True |

- **ID properties (in this order):** `environmentId` → `username`
- **Embedding:** ON (source: fullName, role)

### N10. Patient
- **Key:** `Patient` · **Label:** Patient
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A migrated patient demographic record (contains PHI; never embedded).
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `patientId` | String | Patient ID | Yes | Yes |  |
| `firstName` | String | First name | Yes |  |  |
| `lastName` | String | Last name | Yes | Yes |  |
| `dateOfBirth` | Date | Date of birth | Yes |  |  |
| `sex` | String | Sex |  |  |  |
| `state` | String | State |  |  |  |
| `phone` | String | Phone |  |  |  |
| `email` | String | Email |  |  |  |

- **ID properties (in this order):** `environmentId` → `patientId`
- **Embedding:** OFF

### N11. ImportBatch
- **Key:** `ImportBatch` · **Label:** Import batch
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** One bulk load (or dry run) of a file into the EMR, with per-row results. Can be rolled back.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `batchId` | String | Import batch ID | Yes | Yes |  |
| `entity` | Enum (if missing: String) | Record type loaded | Yes | Yes | locations, departments, providers, appointment-types, users, patients, appointments |
| `sourceName` | String | Source file name |  |  |  |
| `status` | Enum (if missing: String) | Status |  | Yes | Completed, Dry run, Rolled back |
| `total` | Number | Rows in file |  |  |  |
| `loaded` | Number | Rows loaded |  |  |  |
| `rejected` | Number | Rows rejected |  |  |  |
| `actor` | String | Loaded by |  |  |  |
| `loadedAt` | Date | Loaded at |  |  |  |

- **ID properties (in this order):** `environmentId` → `batchId`
- **Embedding:** OFF

### N12. Exception
- **Key:** `Exception` · **Label:** Exception
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A deviation from a template standard that a human must approve (EMR Exceptions page), e.g. BH_NEW_30 at 30 min vs the 45-min standard.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `exceptionId` | String | Exception ID | Yes | Yes |  |
| `kind` | String | Kind |  |  |  |
| `field` | String | Field |  |  |  |
| `standardValue` | JSON (if missing: String) | Standard value |  |  |  |
| `requestedValue` | JSON (if missing: String) | Requested value |  |  |  |
| `scope` | String | Scope |  |  |  |
| `reason` | String | Reason |  |  |  |
| `status` | Enum (if missing: String) | Status |  | Yes | Pending, Approved, Rejected, Withdrawn, Superseded · default: Pending |
| `decidedAt` | Date | Decided at |  |  |  |
| `decisionComment` | String | Decision comment |  |  |  |

- **ID properties (in this order):** `environmentId` → `exceptionId`
- **Embedding:** ON (source: reason, decisionComment)

### N13. ScopeFact
- **Key:** `ScopeFact` · **Label:** Scope fact
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A single agreed fact about the client build (Case Intake / Commercial Handoff), e.g. "Locations in scope = 2", with its source and approval status.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `factId` | String | Fact ID | Yes | Yes |  |
| `domain` | String | Domain |  |  |  |
| `field` | String | Field | Yes |  |  |
| `value` | String | Value |  |  |  |
| `status` | Enum (if missing: String) | Status |  | Yes | Approved, Conditional, Pending, Missing, Confirmed |
| `source` | String | Source |  |  |  |

- **ID properties (in this order):** `environmentId` → `factId`
- **Embedding:** ON (source: field, value)

### N14. Question
- **Key:** `Question` · **Label:** Questionnaire question
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A discovery question and the client's answer (Partial Questionnaire). Gaps and conflicts become Issues.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `questionId` | String | Question ID | Yes | Yes |  |
| `question` | String | Question | Yes |  |  |
| `response` | String | Response |  |  |  |
| `status` | Enum (if missing: String) | Status |  | Yes | Confirmed, Partial, Unanswered, Conflict |
| `gap` | String | Conflict / gap |  |  |  |

- **ID properties (in this order):** `environmentId` → `questionId`
- **Embedding:** ON (source: question, response)

### N15. Issue
- **Key:** `Issue` · **Label:** Issue
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** Anything that stands between the environment and go-live: an EMR integrity rejection, a Beacon business-rule failure, or a gap/conflict found in documents.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `issueId` | String | Issue ID | Yes | Yes |  |
| `title` | String | Title | Yes |  |  |
| `description` | String | Description |  |  |  |
| `category` | Enum (if missing: String) | Category |  | Yes | missing_data, invalid_value, unknown_reference, duplicate, business_rule, policy_deviation, document_gap, conflict |
| `detectedBy` | Enum (if missing: String) | Detected by |  | Yes | emr_integrity, beacon_validation, document_extraction, human |
| `emrErrorCode` | Enum (if missing: String) | EMR error code |  |  | REQUIRED, INVALID_FORMAT, INVALID_VALUE, UNKNOWN_REFERENCE, DUPLICATE_KEY, KEY_IMMUTABLE |
| `severity` | Enum (if missing: String) | Severity |  | Yes | Critical, High, Medium, Low · default: Medium |
| `status` | Enum (if missing: String) | Status |  | Yes | Open, In progress, Resolved, Accepted risk · default: Open |
| `field` | String | Field |  |  |  |
| `rowNumber` | Number | Source row number |  |  |  |
| `resolution` | String | Resolution |  |  |  |

- **ID properties (in this order):** `environmentId` → `issueId`
- **Embedding:** ON (source: title, description)

### N16. Stakeholder
- **Key:** `Stakeholder` · **Label:** Stakeholder
- **Level:** 2 · **Parent:** EMR environment (key `Environment`)
- **Description:** A person or role involved in the onboarding, on the client or vendor side (practice owner, credentialing lead, implementation lead, reviewer).
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `name` | String | Name or role title | Yes | Yes |  |
| `role` | String | Role |  |  |  |
| `side` | Enum (if missing: String) | Side |  | Yes | client, vendor |
| `email` | String | Email |  |  |  |

- **ID properties (in this order):** `environmentId` → `name`
- **Embedding:** ON (source: name, role)

### N17. Department
- **Key:** `Department` · **Label:** Department
- **Level:** 3 · **Parent:** Location (key `Location`)
- **Description:** A department within a location. Patients and appointments reference it.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `code` | String | Department code | Yes | Yes |  |
| `name` | String | Department name | Yes | Yes |  |
| `specialty` | String | Specialty |  |  |  |
| `active` | Boolean | Active |  |  | default: True |

- **ID properties (in this order):** `environmentId` → `code`
- **Embedding:** ON (source: name, specialty)

### N18. Appointment
- **Key:** `Appointment` · **Label:** Appointment
- **Level:** 3 · **Parent:** Patient (key `Patient`)
- **Description:** A migrated or booked appointment. Duration is a snapshot of its appointment type at booking time.
- **Properties:**

| key | Type | Label | Required | Indexed | Enum values / default |
|---|---|---|---|---|---|
| `environmentId` | String | EMR environment ID | Yes | Yes |  |
| `appointmentId` | String | Appointment ID | Yes | Yes |  |
| `date` | Date | Date | Yes | Yes |  |
| `time` | String | Start time (HH:mm) | Yes |  |  |
| `durationMinutes` | Number | Duration (minutes) |  |  |  |
| `status` | Enum (if missing: String) | Status |  | Yes | Scheduled, Checked in, Completed, Cancelled, No-show · default: Scheduled |
| `notes` | String | Notes |  |  |  |

- **ID properties (in this order):** `environmentId` → `appointmentId`
- **Embedding:** OFF

---
## Part 2: Edge types

Directed is **ON** for every edge. "Containment" ON only where marked.

### E1. HAS_ENVIRONMENT
- **Key:** `HAS_ENVIRONMENT` · **Label:** has environment · **Inverse label:** environment of
- **Description:** An organization has one or more EMR environments (e.g. build, test, live).
- **Cardinality:** One to many · **Containment:** ON
- **From:** Organization
- **To:** EMR environment
- **Properties:** none. Delete the empty property row if the form adds one.

### E2. HAS_PATTERN
- **Key:** `HAS_PATTERN` · **Label:** has standard pattern · **Inverse label:** pattern of
- **Description:** Standard patterns that come with a template.
- **Cardinality:** One to many · **Containment:** ON
- **From:** Specialty template
- **To:** Standard pattern
- **Properties:** none. Delete the empty property row if the form adds one.

### E3. HAS_READINESS_RULE
- **Key:** `HAS_READINESS_RULE` · **Label:** has readiness rule · **Inverse label:** readiness rule of
- **Description:** Go-live gates that apply to environments built from the template.
- **Cardinality:** One to many · **Containment:** ON
- **From:** Specialty template
- **To:** Readiness rule
- **Properties:** none. Delete the empty property row if the form adds one.

### E4. CONTAINS
- **Key:** `CONTAINS` · **Label:** contains · **Inverse label:** belongs to environment
- **Description:** Everything configured, migrated or tracked for one client build.
- **Cardinality:** One to many · **Containment:** ON
- **From:** EMR environment
- **To:** Location, Provider, Appointment type, User, Patient, Import batch, Exception, Scope fact, Questionnaire question, Issue, Stakeholder
- **Properties:** none. Delete the empty property row if the form adds one.

### E5. HAS_DEPARTMENT
- **Key:** `HAS_DEPARTMENT` · **Label:** has department · **Inverse label:** department of
- **Description:** EMR: Department.locationCode.
- **Cardinality:** One to many · **Containment:** ON
- **From:** Location
- **To:** Department
- **Properties:** none. Delete the empty property row if the form adds one.

### E6. HAS_APPOINTMENT
- **Key:** `HAS_APPOINTMENT` · **Label:** has appointment · **Inverse label:** appointment for
- **Description:** EMR: Appointment.patientId.
- **Cardinality:** One to many · **Containment:** ON
- **From:** Patient
- **To:** Appointment
- **Properties:** none. Delete the empty property row if the form adds one.

### E7. APPLIED_TO
- **Key:** `APPLIED_TO` · **Label:** applied to · **Inverse label:** built from template
- **Description:** EMR: Environment.templateId. Sets the standards deviations are measured against.
- **Cardinality:** One to many · **Containment:** off
- **From:** Specialty template
- **To:** EMR environment
- **Properties:** none. Delete the empty property row if the form adds one.

### E8. PRACTICES_AT
- **Key:** `PRACTICES_AT` · **Label:** practices at · **Inverse label:** has provider
- **Description:** EMR: Provider.locationCodes.
- **Cardinality:** Many to many · **Containment:** off
- **From:** Provider
- **To:** Location
- **Properties:** none. Delete the empty property row if the form adds one.

### E9. OFFERED_AT
- **Key:** `OFFERED_AT` · **Label:** offered at · **Inverse label:** offers appointment type
- **Description:** EMR: AppointmentType.locationCodes. No edge = offered at every location.
- **Cardinality:** Many to many · **Containment:** off
- **From:** Appointment type
- **To:** Location
- **Properties:** none. Delete the empty property row if the form adds one.

### E10. IS_PROVIDER
- **Key:** `IS_PROVIDER` · **Label:** is provider · **Inverse label:** has user account
- **Description:** EMR: User.providerId (clinician logins).
- **Cardinality:** One to one · **Containment:** off
- **From:** User
- **To:** Provider
- **Properties:** none. Delete the empty property row if the form adds one.

### E11. REGISTERS
- **Key:** `REGISTERS` · **Label:** registers patient · **Inverse label:** registered in
- **Description:** EMR: Patient.departmentCode (optional in the EMR; Beacon treats a missing one as an Issue).
- **Cardinality:** One to many · **Containment:** off
- **From:** Department
- **To:** Patient
- **Properties:** none. Delete the empty property row if the form adds one.

### E12. SEES
- **Key:** `SEES` · **Label:** sees · **Inverse label:** seen by
- **Description:** EMR: Appointment.providerId.
- **Cardinality:** One to many · **Containment:** off
- **From:** Provider
- **To:** Appointment
- **Properties:** none. Delete the empty property row if the form adds one.

### E13. HOSTS
- **Key:** `HOSTS` · **Label:** hosts · **Inverse label:** held in
- **Description:** EMR: Appointment.departmentCode.
- **Cardinality:** One to many · **Containment:** off
- **From:** Department
- **To:** Appointment
- **Properties:** none. Delete the empty property row if the form adds one.

### E14. CLASSIFIES
- **Key:** `CLASSIFIES` · **Label:** classifies · **Inverse label:** is of type
- **Description:** EMR: Appointment.appointmentTypeCode.
- **Cardinality:** One to many · **Containment:** off
- **From:** Appointment type
- **To:** Appointment
- **Properties:** none. Delete the empty property row if the form adds one.

### E15. LOADED
- **Key:** `LOADED` · **Label:** loaded · **Inverse label:** loaded by batch
- **Description:** EMR: <record>.importBatchId. Rolling a batch back deletes these records.
- **Cardinality:** One to many · **Containment:** off
- **From:** Import batch
- **To:** Location, Department, Provider, Appointment type, User, Patient, Appointment
- **Properties:** none. Delete the empty property row if the form adds one.

### E16. HAS_EXCEPTION
- **Key:** `HAS_EXCEPTION` · **Label:** has exception · **Inverse label:** raised for
- **Description:** EMR: Exception.entityType + entityKey. The record whose value deviates from the standard.
- **Cardinality:** One to many · **Containment:** off
- **From:** Location, Department, Provider, Appointment type, User
- **To:** Exception
- **Properties:** none. Delete the empty property row if the form adds one.

### E17. DEVIATES_FROM
- **Key:** `DEVIATES_FROM` · **Label:** deviated from by · **Inverse label:** deviates from
- **Description:** Which standard pattern the exception departs from (e.g. P-001 New patient = 45 min).
- **Cardinality:** One to many · **Containment:** off
- **From:** Standard pattern
- **To:** Exception
- **Properties:** none. Delete the empty property row if the form adds one.

### E18. DECIDED
- **Key:** `DECIDED` · **Label:** decided · **Inverse label:** decided by
- **Description:** EMR: Exception.decidedBy. The human approval or rejection.
- **Cardinality:** One to many · **Containment:** off
- **From:** Stakeholder
- **To:** Exception
- **Properties:** `decision` (Enum (if missing: String): Approved, Rejected); `decidedAt` (Date)

### E19. JUSTIFIES
- **Key:** `JUSTIFIES` · **Label:** justifies · **Inverse label:** justified by
- **Description:** The agreed fact or client answer that is the reason for the exception (e.g. kickoff: East uses a shorter assessment).
- **Cardinality:** Many to many · **Containment:** off
- **From:** Scope fact, Questionnaire question
- **To:** Exception
- **Properties:** none. Delete the empty property row if the form adds one.

### E20. INFORMS
- **Key:** `INFORMS` · **Label:** informs · **Inverse label:** informed by
- **Description:** A questionnaire answer that establishes or changes a scope fact.
- **Cardinality:** Many to many · **Containment:** off
- **From:** Questionnaire question
- **To:** Scope fact
- **Properties:** none. Delete the empty property row if the form adds one.

### E21. SPECIFIES
- **Key:** `SPECIFIES` · **Label:** specifies · **Inverse label:** specified by
- **Description:** Answers "why is this configured this way?": the scope fact a configuration record implements.
- **Cardinality:** Many to many · **Containment:** off
- **From:** Scope fact
- **To:** Location, Department, Provider, Appointment type, User
- **Properties:** none. Delete the empty property row if the form adds one.

### E22. OWNS
- **Key:** `OWNS` · **Label:** owns · **Inverse label:** owned by
- **Description:** Who must supply, confirm or fix it.
- **Cardinality:** One to many · **Containment:** off
- **From:** Stakeholder
- **To:** Scope fact, Questionnaire question, Issue
- **Properties:** none. Delete the empty property row if the form adds one.

### E23. RAISED
- **Key:** `RAISED` · **Label:** raised · **Inverse label:** raised by import
- **Description:** A rejected import row becomes an Issue (with rowNumber and emrErrorCode).
- **Cardinality:** One to many · **Containment:** off
- **From:** Import batch
- **To:** Issue
- **Properties:** none. Delete the empty property row if the form adds one.

### E24. AFFECTS
- **Key:** `AFFECTS` · **Label:** affects · **Inverse label:** affected by
- **Description:** The records or facts an issue is about.
- **Cardinality:** Many to many · **Containment:** off
- **From:** Issue
- **To:** Location, Department, Provider, Appointment type, User, Patient, Appointment, Scope fact, Questionnaire question, EMR environment
- **Properties:** none. Delete the empty property row if the form adds one.

### E25. CAUSES
- **Key:** `CAUSES` · **Label:** causes · **Inverse label:** caused by
- **Description:** Root-cause link: one upstream issue explains many downstream ones (P1006 has no NPI → 25 appointment rows rejected).
- **Cardinality:** One to many · **Containment:** off
- **From:** Issue
- **To:** Issue
- **Properties:** none. Delete the empty property row if the form adds one.

### E26. FAILS
- **Key:** `FAILS` · **Label:** fails · **Inverse label:** failed by
- **Description:** The go-live gate this open issue blocks.
- **Cardinality:** Many to many · **Containment:** off
- **From:** Issue
- **To:** Readiness rule
- **Properties:** none. Delete the empty property row if the form adds one.
