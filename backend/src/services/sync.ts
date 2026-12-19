import crypto from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { remember, space_for } from "./memory.js";

export interface SyncStatusResult {
  opId: string;
  status: "synced" | "pending" | "failed" | "cancelled";
  sourceId: string | null;
  error: string | null;
}

export async function recordAudit(
  db: Pool | PoolClient,
  patientId: string,
  actor: string,
  action: string,
  details: Record<string, unknown> = {}
): Promise<void> {
  await db.query(
    `INSERT INTO audit_events (id, patient_id, actor, action, details_json)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [crypto.randomUUID(), patientId, actor, action, JSON.stringify(details)]
  );
}

async function isPatientDeleted(pool: Pool, patientId: string): Promise<boolean> {
  const { rows } = await pool.query<{ is_deleted: boolean }>(
    `SELECT is_deleted FROM patient_profiles WHERE id = $1`,
    [patientId]
  );
  return !rows[0] || rows[0].is_deleted;
}

/**
 * Queues and executes a retry-safe Geniffy memory write for a confirmed hospital visit.
 */
export async function syncVisitToGeniffy(
  pool: Pool,
  patientId: string,
  patientName: string,
  visitId: string,
  clinicalNote: string
): Promise<SyncStatusResult> {
  if (await isPatientDeleted(pool, patientId)) {
    return {
      opId: "cancelled",
      status: "cancelled",
      sourceId: null,
      error: "Patient history has been deleted; synchronization cancelled.",
    };
  }

  const idempotencyKey = `visit:${visitId}`;
  const existingRes = await pool.query<{
    id: string;
    status: SyncStatusResult["status"];
    source_id: string | null;
    last_error: string | null;
  }>(
    `SELECT id, status, source_id, last_error FROM geniffy_sync_status WHERE idempotency_key = $1`,
    [idempotencyKey]
  );
  const existing = existingRes.rows[0];

  if (existing && (existing.status === "synced" || existing.status === "cancelled")) {
    return {
      opId: existing.id,
      status: existing.status,
      sourceId: existing.source_id,
      error: existing.last_error,
    };
  }

  const opId = existing?.id ?? crypto.randomUUID();
  if (!existing) {
    await pool.query(
      `INSERT INTO geniffy_sync_status (id, patient_id, op_type, target_id, idempotency_key, payload_text, status)
       VALUES ($1, $2, 'remember_visit', $3, $4, $5, 'pending')`,
      [opId, patientId, visitId, idempotencyKey, clinicalNote]
    );
  }

  try {
    await space_for(patientId).setPerson(patientName);
    const saved = await remember(patientId, clinicalNote);

    if (await isPatientDeleted(pool, patientId)) {
      await pool.query(
        `UPDATE geniffy_sync_status SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [opId]
      );
      return {
        opId,
        status: "cancelled",
        sourceId: null,
        error: "Patient deleted during synchronization.",
      };
    }

    await pool.query(
      `UPDATE geniffy_sync_status
       SET status = 'synced', source_id = $1, attempts = attempts + 1, last_error = NULL, updated_at = NOW()
       WHERE id = $2`,
      [saved.sourceId, opId]
    );
    await pool.query(
      `UPDATE hospital_visits SET geniffy_source_id = $1, geniffy_sync_status = 'synced' WHERE id = $2`,
      [saved.sourceId, visitId]
    );
    await pool.query(
      `UPDATE medications SET geniffy_sync_status = 'synced', updated_at = NOW() WHERE visit_id = $1`,
      [visitId]
    );

    return {
      opId,
      status: "synced",
      sourceId: saved.sourceId,
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Geniffy synchronization failed";

    if (!(await isPatientDeleted(pool, patientId))) {
      await pool.query(
        `UPDATE geniffy_sync_status
         SET status = 'failed', attempts = attempts + 1, last_error = $1, updated_at = NOW()
         WHERE id = $2`,
        [message, opId]
      );
      await pool.query(
        `UPDATE hospital_visits SET geniffy_sync_status = 'failed' WHERE id = $1`,
        [visitId]
      );
      await pool.query(
        `UPDATE medications SET geniffy_sync_status = 'failed', updated_at = NOW() WHERE visit_id = $1`,
        [visitId]
      );
    }

    return {
      opId,
      status: "failed",
      sourceId: null,
      error: message,
    };
  }
}

export async function cancelPendingSyncOps(pool: Pool, patientId: string): Promise<number> {
  const res = await pool.query(
    `UPDATE geniffy_sync_status
     SET status = 'cancelled', last_error = 'Cancelled due to patient memory deletion', updated_at = NOW()
     WHERE patient_id = $1 AND status IN ('pending', 'failed')`,
    [patientId]
  );
  return res.rowCount ?? 0;
}
