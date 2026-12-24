import { pool } from './index.ts';

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS "users" (
    "id" serial PRIMARY KEY NOT NULL,
    "uid" text UNIQUE,
    "email" text NOT NULL UNIQUE,
    "password_hash" text,
    "role" text DEFAULT 'patient' NOT NULL,
    "full_name" text NOT NULL,
    "phone" text DEFAULT '',
    "avatar_url" text DEFAULT '',
    "preferred_language" text DEFAULT 'en' NOT NULL,
    "is_demo" boolean DEFAULT false NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "dispensing_stations" (
    "id" serial PRIMARY KEY NOT NULL,
    "code" text NOT NULL UNIQUE,
    "name" text NOT NULL,
    "address" text NOT NULL,
    "village" text NOT NULL,
    "district" text NOT NULL,
    "state" text DEFAULT 'Gujarat' NOT NULL,
    "pincode" text DEFAULT '' NOT NULL,
    "latitude" double precision NOT NULL,
    "longitude" double precision NOT NULL,
    "coverage_radius_km" double precision DEFAULT 10 NOT NULL,
    "phone" text NOT NULL,
    "operating_hours" text DEFAULT '08:00 AM - 08:00 PM' NOT NULL,
    "status" text DEFAULT 'open' NOT NULL,
    "capacity_packs_per_day" integer DEFAULT 80 NOT NULL,
    "is_demo" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "patient_profiles" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
    "age" integer DEFAULT 60,
    "gender" text DEFAULT '',
    "village" text DEFAULT '',
    "address" text DEFAULT '',
    "latitude" double precision DEFAULT 22.5645,
    "longitude" double precision DEFAULT 72.9289,
    "emergency_contact_name" text DEFAULT '',
    "emergency_contact_phone" text DEFAULT '',
    "preferred_language" text DEFAULT 'en' NOT NULL,
    "assigned_station_id" integer REFERENCES "dispensing_stations"("id"),
    "assigned_doctor_id" integer REFERENCES "users"("id"),
    "allergies" text DEFAULT 'None reported',
    "conditions" text DEFAULT '',
    "large_text_enabled" boolean DEFAULT false NOT NULL,
    "high_contrast_enabled" boolean DEFAULT false NOT NULL,
    "voice_reminders_enabled" boolean DEFAULT true NOT NULL,
    "browser_notifications_enabled" boolean DEFAULT false NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "caregiver_links" (
    "id" serial PRIMARY KEY NOT NULL,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "caregiver_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "relationship" text DEFAULT 'Family Member' NOT NULL,
    "consent_status" text DEFAULT 'approved' NOT NULL,
    "can_view_schedule" boolean DEFAULT true NOT NULL,
    "can_view_adherence" boolean DEFAULT true NOT NULL,
    "can_receive_missed_dose_alerts" boolean DEFAULT true NOT NULL,
    "can_view_refills" boolean DEFAULT true NOT NULL,
    "consent_granted_at" timestamp DEFAULT now(),
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "doctor_profiles" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
    "license_number" text NOT NULL,
    "specialty" text DEFAULT 'Community & Family Medicine' NOT NULL,
    "clinic_name" text NOT NULL,
    "clinic_phone" text DEFAULT '',
    "availability" text DEFAULT 'Mon-Sat · 09:00 AM - 05:00 PM',
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "pharmacist_profiles" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
    "license_number" text NOT NULL,
    "station_id" integer REFERENCES "dispensing_stations"("id"),
    "shift_hours" text DEFAULT '08:00 AM - 04:00 PM',
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "prescriptions" (
    "id" serial PRIMARY KEY NOT NULL,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "station_id" integer REFERENCES "dispensing_stations"("id"),
    "doctor_name" text DEFAULT '',
    "prescription_date" text DEFAULT '',
    "file_url" text DEFAULT '',
    "file_mime_type" text DEFAULT '',
    "file_original_name" text DEFAULT '',
    "file_data_base64" text,
    "status" text DEFAULT 'uploaded' NOT NULL,
    "ai_extraction_raw" jsonb,
    "ai_unclear_notes" text DEFAULT '',
    "pharmacist_notes" text DEFAULT '',
    "verified_by_id" integer REFERENCES "users"("id"),
    "verified_at" timestamp,
    "is_demo" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "prescription_medications" (
    "id" serial PRIMARY KEY NOT NULL,
    "prescription_id" integer NOT NULL REFERENCES "prescriptions"("id") ON DELETE CASCADE,
    "medicine_name" text NOT NULL,
    "generic_name" text DEFAULT '',
    "strength" text DEFAULT '',
    "form" text DEFAULT 'Tablet',
    "dosage" text DEFAULT '1 tablet',
    "frequency_code" text DEFAULT 'OD',
    "morning_qty" integer DEFAULT 0 NOT NULL,
    "afternoon_qty" integer DEFAULT 0 NOT NULL,
    "night_qty" integer DEFAULT 0 NOT NULL,
    "duration_days" integer DEFAULT 30 NOT NULL,
    "total_quantity" integer DEFAULT 30 NOT NULL,
    "food_timing" text DEFAULT 'after_food',
    "purpose_simple" text DEFAULT '',
    "instructions_verified" text DEFAULT '',
    "unclear_flag" boolean DEFAULT false NOT NULL,
    "is_verified" boolean DEFAULT false NOT NULL,
    "verified_by_id" integer REFERENCES "users"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "pharmacist_verifications" (
    "id" serial PRIMARY KEY NOT NULL,
    "prescription_id" integer NOT NULL REFERENCES "prescriptions"("id") ON DELETE CASCADE,
    "pharmacist_id" integer NOT NULL REFERENCES "users"("id"),
    "decision" text NOT NULL,
    "checklist_readability" boolean DEFAULT false NOT NULL,
    "checklist_dosage" boolean DEFAULT false NOT NULL,
    "checklist_interactions" boolean DEFAULT false NOT NULL,
    "checklist_duration" boolean DEFAULT false NOT NULL,
    "notes" text DEFAULT '',
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "medication_schedules" (
    "id" serial PRIMARY KEY NOT NULL,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "prescription_id" integer REFERENCES "prescriptions"("id") ON DELETE SET NULL,
    "prescription_medication_id" integer REFERENCES "prescription_medications"("id") ON DELETE SET NULL,
    "medicine_name" text NOT NULL,
    "strength" text DEFAULT '',
    "dosage" text NOT NULL,
    "time_slot" text NOT NULL,
    "scheduled_time" text DEFAULT '08:00' NOT NULL,
    "food_timing" text DEFAULT 'after_food',
    "instructions" text DEFAULT '',
    "start_date" text NOT NULL,
    "end_date" text NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "medication_packs" (
    "id" serial PRIMARY KEY NOT NULL,
    "pack_code" text NOT NULL UNIQUE,
    "prescription_id" integer NOT NULL REFERENCES "prescriptions"("id") ON DELETE CASCADE,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "station_id" integer REFERENCES "dispensing_stations"("id"),
    "pharmacist_id" integer REFERENCES "users"("id"),
    "workflow_status" text DEFAULT 'approved' NOT NULL,
    "days_supply" integer DEFAULT 7 NOT NULL,
    "start_date" text NOT NULL,
    "end_date" text NOT NULL,
    "total_morning_tablets" integer DEFAULT 0 NOT NULL,
    "total_afternoon_tablets" integer DEFAULT 0 NOT NULL,
    "total_night_tablets" integer DEFAULT 0 NOT NULL,
    "check_identity" boolean DEFAULT false NOT NULL,
    "check_count" boolean DEFAULT false NOT NULL,
    "check_labels" boolean DEFAULT false NOT NULL,
    "check_expiry" boolean DEFAULT false NOT NULL,
    "verified_by_id" integer REFERENCES "users"("id"),
    "verified_at" timestamp,
    "dispensed_at" timestamp,
    "notes" text DEFAULT '',
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "pack_items" (
    "id" serial PRIMARY KEY NOT NULL,
    "pack_id" integer NOT NULL REFERENCES "medication_packs"("id") ON DELETE CASCADE,
    "day_number" integer NOT NULL,
    "pack_date" text NOT NULL,
    "time_slot" text NOT NULL,
    "medicine_name" text NOT NULL,
    "strength" text DEFAULT '',
    "quantity" integer DEFAULT 1 NOT NULL,
    "instructions" text DEFAULT ''
  );`,
  `CREATE TABLE IF NOT EXISTS "dose_reminders" (
    "id" serial PRIMARY KEY NOT NULL,
    "schedule_id" integer REFERENCES "medication_schedules"("id") ON DELETE CASCADE,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "reminder_time" text NOT NULL,
    "language" text DEFAULT 'en' NOT NULL,
    "voice_enabled" boolean DEFAULT true NOT NULL,
    "channel" text DEFAULT 'app' NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "last_acknowledged_at" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "dose_adherence_logs" (
    "id" serial PRIMARY KEY NOT NULL,
    "schedule_id" integer REFERENCES "medication_schedules"("id") ON DELETE SET NULL,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "log_date" text NOT NULL,
    "time_slot" text NOT NULL,
    "medicine_name" text NOT NULL,
    "dosage" text DEFAULT '1 tablet',
    "status" text DEFAULT 'taken' NOT NULL,
    "recorded_at" timestamp DEFAULT now() NOT NULL,
    "delay_minutes" integer DEFAULT 0,
    "notes" text DEFAULT '',
    "logged_by_id" integer REFERENCES "users"("id"),
    "caregiver_notified" boolean DEFAULT false NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "refill_records" (
    "id" serial PRIMARY KEY NOT NULL,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "prescription_id" integer REFERENCES "prescriptions"("id") ON DELETE SET NULL,
    "station_id" integer REFERENCES "dispensing_stations"("id"),
    "medicine_summary" text NOT NULL,
    "quantity_dispensed" integer DEFAULT 30 NOT NULL,
    "daily_consumption" integer DEFAULT 2 NOT NULL,
    "start_date" text NOT NULL,
    "estimated_run_out_date" text NOT NULL,
    "status" text DEFAULT 'due_soon' NOT NULL,
    "requested_at" timestamp,
    "fulfilled_at" timestamp,
    "notes" text DEFAULT '',
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "side_effect_reports" (
    "id" serial PRIMARY KEY NOT NULL,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "medication_name" text DEFAULT '',
    "symptom_title" text NOT NULL,
    "description" text NOT NULL,
    "severity" text DEFAULT 'mild' NOT NULL,
    "onset_time" text DEFAULT '',
    "is_red_flag" boolean DEFAULT false NOT NULL,
    "ai_triage_summary" text DEFAULT '',
    "ai_emergency_guidance" text DEFAULT '',
    "status" text DEFAULT 'open' NOT NULL,
    "doctor_response" text DEFAULT '',
    "doctor_id" integer REFERENCES "users"("id"),
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "symptom_escalations" (
    "id" serial PRIMARY KEY NOT NULL,
    "report_id" integer NOT NULL REFERENCES "side_effect_reports"("id") ON DELETE CASCADE,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "doctor_id" integer REFERENCES "users"("id"),
    "urgency" text DEFAULT 'routine' NOT NULL,
    "reason" text NOT NULL,
    "red_flag_keywords" text DEFAULT '',
    "acknowledged_at" timestamp,
    "resolved_at" timestamp,
    "resolution_notes" text DEFAULT '',
    "status" text DEFAULT 'open' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "notifications" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "category" text DEFAULT 'system' NOT NULL,
    "title" text NOT NULL,
    "message" text NOT NULL,
    "language" text DEFAULT 'en' NOT NULL,
    "is_read" boolean DEFAULT false NOT NULL,
    "link_tab" text DEFAULT '',
    "related_id" integer,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "doctor_notes" (
    "id" serial PRIMARY KEY NOT NULL,
    "patient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "doctor_id" integer NOT NULL REFERENCES "users"("id"),
    "note_type" text DEFAULT 'clinical' NOT NULL,
    "source_tag" text DEFAULT 'verified_clinical' NOT NULL,
    "title" text NOT NULL,
    "content" text NOT NULL,
    "follow_up_date" text DEFAULT '',
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "station_inventory" (
    "id" serial PRIMARY KEY NOT NULL,
    "station_id" integer NOT NULL REFERENCES "dispensing_stations"("id") ON DELETE CASCADE,
    "medicine_name" text NOT NULL,
    "strength" text DEFAULT '',
    "form" text DEFAULT 'Tablet',
    "stock_units" integer DEFAULT 0 NOT NULL,
    "reorder_level" integer DEFAULT 100 NOT NULL,
    "expiry_date" text DEFAULT '2027-12-31',
    "status" text DEFAULT 'in_stock' NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" serial PRIMARY KEY NOT NULL,
    "actor_id" integer REFERENCES "users"("id"),
    "actor_role" text DEFAULT 'system',
    "action" text NOT NULL,
    "entity_type" text NOT NULL,
    "entity_id" integer,
    "summary" text NOT NULL,
    "metadata" jsonb,
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS "ai_chat_messages" (
    "id" serial PRIMARY KEY NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "role" text NOT NULL,
    "language" text DEFAULT 'en' NOT NULL,
    "content" text NOT NULL,
    "safety_warning" text DEFAULT '',
    "created_at" timestamp DEFAULT now() NOT NULL
  );`,
];

let schemaReadyPromise: Promise<void> | null = null;
let schemaInitialized = false;

export async function ensureDatabaseSchema(): Promise<void> {
  if (schemaInitialized) return;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const client = await pool.connect();
      try {
        for (const stmt of SCHEMA_STATEMENTS) {
          await client.query(stmt);
        }
        schemaInitialized = true;
      } finally {
        client.release();
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
}
