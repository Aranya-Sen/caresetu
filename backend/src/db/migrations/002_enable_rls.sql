-- CareSetu Phase 0.5A.1: Enable Row Level Security (RLS) on all sensitive tables.
-- With RLS enabled and no permissive anon/authenticated policies, Supabase Data API
-- anonymous and unauthorized access is denied by default. Backend connections enforce
-- JWT ownership and consent in application middleware.

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospital_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE diagnoses ENABLE ROW LEVEL SECURITY;
ALTER TABLE medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE medication_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE allergies ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE geniffy_sync_status ENABLE ROW LEVEL SECURITY;
