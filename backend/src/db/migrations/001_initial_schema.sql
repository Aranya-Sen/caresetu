-- CareSetu Phase 0.5A.1: Supabase PostgreSQL Initial Schema
-- Note: Structured clinical records live here; contextual cross-hospital memory lives in Geniffy (user_<id>).

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT UNIQUE,
  patient_code TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'clinician', 'admin')),
  pin_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patient_profiles (
  id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'bn')),
  dob DATE NOT NULL,
  blood_group TEXT NOT NULL,
  emergency_contact TEXT NOT NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patient_consents (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('clinical_read', 'clinical_write', 'emergency_passport', 'full_handoff')),
  granted_to_hospital TEXT NOT NULL DEFAULT '*',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  UNIQUE (patient_id, scope, granted_to_hospital)
);

CREATE TABLE IF NOT EXISTS hospital_visits (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  hospital_name TEXT NOT NULL,
  department TEXT NOT NULL,
  doctor_name TEXT NOT NULL DEFAULT '',
  visit_date DATE NOT NULL,
  clinical_notes TEXT NOT NULL DEFAULT '',
  geniffy_source_id TEXT,
  geniffy_sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (geniffy_sync_status IN ('pending', 'synced', 'failed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS diagnoses (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  visit_id UUID NOT NULL REFERENCES hospital_visits(id) ON DELETE CASCADE,
  diagnosis_text TEXT NOT NULL,
  icd_code TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  diagnosed_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medications (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  visit_id UUID NOT NULL REFERENCES hospital_visits(id) ON DELETE CASCADE,
  drug_name TEXT NOT NULL,
  normalized_drug TEXT NOT NULL,
  dosage TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'once daily',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'changed', 'discontinued')),
  prescribed_date DATE NOT NULL,
  ended_date DATE,
  geniffy_memory_id INTEGER,
  geniffy_sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (geniffy_sync_status IN ('pending', 'synced', 'failed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medication_changes (
  id UUID PRIMARY KEY,
  medication_id UUID NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  previous_dosage TEXT NOT NULL,
  new_dosage TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  correction_note TEXT NOT NULL,
  geniffy_memory_id INTEGER,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS allergies (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  visit_id UUID REFERENCES hospital_visits(id) ON DELETE SET NULL,
  allergen TEXT NOT NULL,
  normalized_allergen TEXT NOT NULL,
  drug_class TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'moderate' CHECK (severity IN ('mild', 'moderate', 'severe')),
  reaction TEXT NOT NULL,
  reported_hospital TEXT NOT NULL,
  reported_date DATE NOT NULL,
  geniffy_source_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medical_tests (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  visit_id UUID NOT NULL REFERENCES hospital_visits(id) ON DELETE CASCADE,
  test_name TEXT NOT NULL,
  normalized_test TEXT NOT NULL,
  result_summary TEXT NOT NULL DEFAULT '',
  test_date DATE NOT NULL,
  hospital_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS doctor_access_grants (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL CHECK (mode IN ('emergency', 'handoff')),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS geniffy_sync_status (
  id UUID PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
  op_type TEXT NOT NULL CHECK (op_type IN ('remember_visit', 'correct_medication', 'forget_space')),
  target_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  payload_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'synced', 'failed', 'cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  source_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consents_patient_scope ON patient_consents(patient_id, scope, is_active);
CREATE INDEX IF NOT EXISTS idx_visits_patient_date ON hospital_visits(patient_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_diagnoses_visit ON diagnoses(visit_id);
CREATE INDEX IF NOT EXISTS idx_meds_patient_status ON medications(patient_id, status);
CREATE INDEX IF NOT EXISTS idx_med_changes_med ON medication_changes(medication_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_allergies_patient_norm ON allergies(patient_id, normalized_allergen);
CREATE INDEX IF NOT EXISTS idx_tests_patient_norm_date ON medical_tests(patient_id, normalized_test, test_date DESC);
CREATE INDEX IF NOT EXISTS idx_grants_token_hash ON doctor_access_grants(token_hash);
CREATE INDEX IF NOT EXISTS idx_audit_patient_time ON audit_events(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_patient_status ON geniffy_sync_status(patient_id, status);
